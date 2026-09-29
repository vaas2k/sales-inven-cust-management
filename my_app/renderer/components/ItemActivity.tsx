import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReactToPrint } from 'react-to-print';

const ItemActivity = () => {
    const [items, setItems] = useState([]);
    const [selectedItem, setSelectedItem] = useState(null);
    const [salesData, setSalesData] = useState([]);
    const [purchaseData, setPurchaseData] = useState([]);
    const [loading, setLoading] = useState(false);
    const [dateFilter, setDateFilter] = useState({
        startDate: '',
        endDate: ''
    });
    const [customerFilter, setCustomerFilter] = useState('');
    const [supplierFilter, setSupplierFilter] = useState('');
    const [saleTypeFilter, setSaleTypeFilter] = useState('all');
    const [transactionType, setTransactionType] = useState('all'); // 'all', 'sales', or 'purchases'
    const [searchTerm, setSearchTerm] = useState('');
    const [timeRange, setTimeRange] = useState('');
    const [itemSearchTerm, setItemSearchTerm] = useState('');
    const [showItemModal, setShowItemModal] = useState(false);

    const [filteredSales, setFilteredSales] = useState([]);
    const [filteredPurchases, setFilteredPurchases] = useState([]);
    const [combinedTransactions, setCombinedTransactions] = useState([]);
    const [printData, setPrintData] = useState(null);
    const printableRef = useRef();

    // Filter items based on search term (name, company, or size)
    const filteredItems = useMemo(() => {
        if (!itemSearchTerm) return items;

        const term = itemSearchTerm.toLowerCase();
        return items.filter(item =>
            item.name.toLowerCase().includes(term) ||
            item.company.toLowerCase().includes(term) ||
            `${item.width}x${item.height} ${item.gm}`.toLowerCase().includes(term)
        );
    }, [items, itemSearchTerm]);

    // Utility to check if two dates fall on the same calendar day
    const isSameDay = (d1, d2) =>
        d1.getFullYear() === d2.getFullYear() &&
        d1.getMonth() === d2.getMonth() &&
        d1.getDate() === d2.getDate();

    // Fetch all items on component mount
    useEffect(() => {
        const fetchItems = async () => {
            try {
                setLoading(true);
                const response = await window.ipc.invoke('get-stock-products');
                setItems(response);
            } catch (error) {
                console.error('Error fetching items:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchItems();
    }, []);

    // Fetch sales and purchase data when item is selected
    useEffect(() => {
        const fetchItemData = async () => {
            if (!selectedItem) return;

            try {
                setLoading(true);

                // Fetch sales data
                const salesResponse = await window.ipc.invoke('get-invoice-for-item', {
                    itemId: selectedItem._id
                });
                setSalesData(salesResponse);

                // Fetch purchase data
                const purchasesResponse = await window.ipc.invoke('get-purchases-for-item', {
                    itemId: selectedItem._id
                });
                setPurchaseData(purchasesResponse);
            } catch (error) {
                console.error('Error fetching item data:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchItemData();
    }, [selectedItem]);

    // Combine and sort transactions by date
    useEffect(() => {
        if (transactionType === 'all') {
            const combined = [
                // Products created after this change retain their opening quantity.
                // Existing products without initialQty are left unchanged because
                // their original stock cannot be reconstructed reliably.
                ...(selectedItem?.initialQty !== undefined ? [{
                    _id: `opening-${selectedItem._id}`,
                    type: 'opening',
                    transactionDate: new Date(selectedItem.createdAt),
                    date: selectedItem.createdAt,
                    initialQty: selectedItem.initialQty,
                    quantityChange: Number(selectedItem.initialQty),
                    customerName: 'Opening stock'
                }] : []),
                ...filteredSales.map(sale => ({
                    ...sale,
                    type: 'sale',
                    transactionDate: new Date(sale.date),
                    quantityChange: -Number(sale.items.find(i => i._id === selectedItem?._id)?.qty || 0)
                })),
                ...filteredPurchases.map(purchase => ({
                    ...purchase,
                    type: 'purchase',
                    transactionDate: new Date(purchase.date),
                    quantityChange: Number(purchase.items.find(i => i._id === selectedItem?._id)?.quantity || 0)
                }))
            ].sort((a, b) => a.transactionDate - b.transactionDate);

            // Running stock makes the effect of every sale and purchase explicit.
            let runningQty = 0;
            const withBalances = combined.map(transaction => {
                const quantityBefore = runningQty;
                runningQty += transaction.quantityChange;
                return { ...transaction, quantityBefore, quantityAfter: runningQty };
            });

            setCombinedTransactions(withBalances);
        }
    }, [filteredSales, filteredPurchases, transactionType, selectedItem]);

    // Apply filters to sales data
    useEffect(() => {
        //@ts-ignore
        let filtered = [...salesData].sort((a, b) => new Date(a.date) - new Date(b.date));
        const today = new Date();

        // Time range filters
        if (timeRange === 'today') {
            filtered = filtered.filter(sale => isSameDay(new Date(sale.date), today));
        } else if (timeRange === 'week') {
            const oneWeekAgo = new Date();
            oneWeekAgo.setDate(today.getDate() - 7);
            filtered = filtered.filter(sale => new Date(sale.date) >= oneWeekAgo);
        } else if (timeRange === 'month') {
            const oneMonthAgo = new Date();
            oneMonthAgo.setMonth(today.getMonth() - 1);
            filtered = filtered.filter(sale => new Date(sale.date) >= oneMonthAgo);
        }

        // Date range filter
        if (dateFilter.startDate && dateFilter.endDate) {
            const start = new Date(dateFilter.startDate);
            const end = new Date(dateFilter.endDate);
            end.setHours(23, 59, 59, 999); // include entire end day

            filtered = filtered.filter(sale => {
                const saleDate = new Date(sale.date);
                return saleDate >= start && saleDate <= end;
            });
        }

        // Other filters
        if (customerFilter) {
            filtered = filtered.filter(sale =>
                sale.customerName.toLowerCase().includes(customerFilter.toLowerCase())
            );
        }

        if (saleTypeFilter !== 'all') {
            filtered = filtered.filter(sale => sale.saleType === saleTypeFilter);
        }

        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            filtered = filtered.filter(sale => {
                const itemInSale = sale.items.find(i => i._id === selectedItem?._id);
                return (
                    sale.invoiceNumber.toString().includes(term) ||
                    sale.customerName.toLowerCase().includes(term) ||
                    (itemInSale?.qty && itemInSale.qty.toString().includes(term)) ||
                    (itemInSale?.amount && itemInSale.amount.toString().includes(term))
                );
            });
        }

        setFilteredSales(filtered);
    }, [salesData, timeRange, dateFilter, customerFilter, saleTypeFilter, searchTerm, selectedItem]);

    // Apply filters to purchase data
    useEffect(() => {
        //@ts-ignore
        let filtered = [...purchaseData].sort((a, b) => new Date(a.date) - new Date(b.date));
        const today = new Date();

        // Time range filters
        if (timeRange === 'today') {
            filtered = filtered.filter(purchase => isSameDay(new Date(purchase.date), today));
        } else if (timeRange === 'week') {
            const oneWeekAgo = new Date();
            oneWeekAgo.setDate(today.getDate() - 7);
            filtered = filtered.filter(purchase => new Date(purchase.date) >= oneWeekAgo);
        } else if (timeRange === 'month') {
            const oneMonthAgo = new Date();
            oneMonthAgo.setMonth(today.getMonth() - 1);
            filtered = filtered.filter(purchase => new Date(purchase.date) >= oneMonthAgo);
        }

        // Date range filter
        if (dateFilter.startDate && dateFilter.endDate) {
            const start = new Date(dateFilter.startDate);
            const end = new Date(dateFilter.endDate);
            end.setHours(23, 59, 59, 999);

            filtered = filtered.filter(purchase => {
                const purchaseDate = new Date(purchase.date);
                return purchaseDate >= start && purchaseDate <= end;
            });
        }

        // Supplier filter
        if (supplierFilter) {
            filtered = filtered.filter(purchase =>
                purchase.purchaserName.toLowerCase().includes(supplierFilter.toLowerCase())
            );
        }

        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            filtered = filtered.filter(purchase => {
                const itemInPurchase = purchase.items.find(i => i._id === selectedItem?._id);
                return (
                    purchase.invoiceNo.toString().includes(term) ||
                    purchase.purchaserName.toLowerCase().includes(term) ||
                    (itemInPurchase?.quantity && itemInPurchase.quantity.toString().includes(term)) ||
                    (itemInPurchase?.amount && itemInPurchase.amount.toString().includes(term))
                );
            });
        }

        setFilteredPurchases(filtered);
    }, [purchaseData, timeRange, dateFilter, supplierFilter, searchTerm, selectedItem]);

    // Calculate totals for summary
    const salesTotals = filteredSales.reduce((acc, sale) => {
        const item = sale.items.find(i => i._id === selectedItem?._id);
        if (item) {
            acc.totalQty += item.qty || 0;
            acc.totalAmount += item.amount || 0;
        }
        return acc;
    }, { totalQty: 0, totalAmount: 0 });

    const purchaseTotals = filteredPurchases.reduce((acc, purchase) => {
        const item = purchase.items.find(i => i._id === selectedItem?._id);
        if (item) {
            acc.totalQty += item.quantity || 0;
            acc.totalAmount += item.amount || 0;
        }
        return acc;
    }, { totalQty: 0, totalAmount: 0 });

    const combinedTotals = {
        totalQty: purchaseTotals.totalQty - salesTotals.totalQty,
        totalPurchases: purchaseTotals.totalAmount,
        totalSales: salesTotals.totalAmount
    };

    const handlePrint = useReactToPrint({
        contentRef: printableRef,
        onAfterPrint: () => {
            setPrintData({});
            console.log('Printing completed')
        },
    });

    const handleDateChange = (e, type) => {
        setDateFilter(prev => ({
            ...prev,
            [type]: e.target.value
        }));
        setTimeRange(''); // Clear time range when custom dates are selected
    };

    const handleTimeRangeClick = (range) => {
        setTimeRange(range);
        // Clear date filter when quick range is selected
        setDateFilter({ startDate: '', endDate: '' });
    };

    const clearFilters = () => {
        setDateFilter({ startDate: '', endDate: '' });
        setCustomerFilter('');
        setSupplierFilter('');
        setSaleTypeFilter('all');
        setSearchTerm('');
        setTimeRange('');
    };

    useEffect(() => {
        if (transactionType === 'sales') {
            setPrintData({
                transactions: filteredSales,
                selectedItem: selectedItem,
                totals: salesTotals.totalAmount,
                transactionType: 'sales'
            })
        }
        else if (transactionType === 'purchases') {
            setPrintData({
                transactions: filteredPurchases,
                selectedItem: selectedItem,
                totals: purchaseTotals.totalAmount,
                transactionType: 'purchases'
            })
        }
        else {
            setPrintData({
                transactions: combinedTransactions,
                selectedItem: selectedItem,
                totals: combinedTotals,
                transactionType: 'combined'
            });
        }
    }, [transactionType])

    console.log(printData);


    return (
        <div className="min-h-screen bg-gray-50">
            {/* Header */}
            {/* <div className="bg-white shadow-sm">
                <div className="container mx-auto px-4 py-4">
                    <h1 className="text-2xl font-bold text-gray-800">Item Activity Report</h1>
                </div>
            </div> */}

            {/* Main Content */}
            <div className="container mx-auto px-4 py-3">
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                    {/* Left Sidebar - Filters */}
                    <div className="lg:col-span-1 space-y-6">
                        {/* Item Selection */}
                        <div className="bg-white rounded-lg shadow p-4 border border-gray-100">
                            <h3 className="font-medium text-gray-700 mb-3">Select Product</h3>

                            <button
                                onClick={() => setShowItemModal(true)}
                                className="w-full px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-md text-left flex justify-between items-center"
                            >
                                {selectedItem ? (
                                    <span>
                                        {selectedItem.name} ({selectedItem.width}x{selectedItem.height} {selectedItem.gm}gm)
                                    </span>
                                ) : (
                                    <span className="text-gray-400">Click to select product</span>
                                )}
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-400" viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                            </button>
                        </div>

                        {/* Quick Filters */}
                        {selectedItem && (
                            <div className="bg-white rounded-lg shadow p-4 border border-gray-100">
                                <h3 className="font-medium text-gray-700 mb-3">Quick Filters</h3>
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-sm text-gray-500 mb-1">Time Range</label>
                                        <div className="grid grid-cols-3 gap-2">
                                            <FilterPill
                                                active={timeRange === 'today'}
                                                onClick={() => handleTimeRangeClick('today')}
                                                label="Today"
                                            />
                                            <FilterPill
                                                active={timeRange === 'week'}
                                                onClick={() => handleTimeRangeClick('week')}
                                                label="Week"
                                            />
                                            <FilterPill
                                                active={timeRange === 'month'}
                                                onClick={() => handleTimeRangeClick('month')}
                                                label="Month"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm text-gray-500 mb-1">Date Range</label>
                                        <div className="space-y-2">
                                            <input
                                                type="date"
                                                onChange={(e) => handleDateChange(e, 'startDate')}
                                                value={dateFilter.startDate}
                                                max={dateFilter.endDate || undefined}
                                                className="w-full px-3 py-2 border border-gray-200 rounded-md text-sm"
                                            />
                                            <input
                                                type="date"
                                                onChange={(e) => handleDateChange(e, 'endDate')}
                                                value={dateFilter.endDate}
                                                min={dateFilter.startDate || undefined}
                                                className="w-full px-3 py-2 border border-gray-200 rounded-md text-sm"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm text-gray-500 mb-1">Transaction Type</label>
                                        <select
                                            value={transactionType}
                                            onChange={(e) => setTransactionType(e.target.value)}
                                            className="w-full px-3 py-2 border border-gray-200 rounded-md text-sm"
                                        >
                                            <option value="all">All Transactions</option>
                                            <option value="sales">Sales Only</option>
                                            <option value="purchases">Purchases Only</option>
                                        </select>
                                    </div>

                                    {transactionType !== 'purchases' && (
                                        <div>
                                            <label className="block text-sm text-gray-500 mb-1">Sale Type</label>
                                            <select
                                                value={saleTypeFilter}
                                                onChange={(e) => setSaleTypeFilter(e.target.value)}
                                                className="w-full px-3 py-2 border border-gray-200 rounded-md text-sm"
                                            >
                                                <option value="all">All Types</option>
                                                <option value="cash">Cash</option>
                                                <option value="loan">Loan</option>
                                            </select>
                                        </div>
                                    )}

                                    {transactionType === 'sales' && (
                                        <div>
                                            <label className="block text-sm text-gray-500 mb-1">Customer</label>
                                            <input
                                                type="text"
                                                placeholder="Filter customers"
                                                value={customerFilter}
                                                onChange={(e) => setCustomerFilter(e.target.value)}
                                                className="w-full px-3 py-2 border border-gray-200 rounded-md text-sm"
                                            />
                                        </div>
                                    )}

                                    {transactionType === 'purchases' && (
                                        <div>
                                            <label className="block text-sm text-gray-500 mb-1">Supplier</label>
                                            <input
                                                type="text"
                                                placeholder="Filter suppliers"
                                                value={supplierFilter}
                                                onChange={(e) => setSupplierFilter(e.target.value)}
                                                className="w-full px-3 py-2 border border-gray-200 rounded-md text-sm"
                                            />
                                        </div>
                                    )}

                                    <button
                                        onClick={clearFilters}
                                        className="w-full py-2 text-sm text-gray-600 hover:text-gray-800 flex items-center justify-center gap-1"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                        </svg>
                                        Clear all filters
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Main Content Area */}
                    <div className="lg:col-span-3 space-y-6">
                        {selectedItem && (
                            <>
                                {/* Item Summary Card */}
                                <div className="bg-white rounded-lg shadow p-6 border border-gray-100">
                                    <div className="flex justify-between items-start mb-4">
                                        <div>
                                            <h2 className="text-xl font-semibold text-gray-800">{selectedItem.name}</h2>
                                            <p className="text-sm text-gray-500">{selectedItem.company} • {selectedItem.type}</p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="px-3 py-1 bg-blue-100 text-blue-800 text-xs font-medium rounded-full">
                                                {selectedItem.width}x{selectedItem.height} {selectedItem.gm}gsm
                                            </span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <StatCard label="Current Stock" value={selectedItem.qty} secondaryValue={undefined} />
                                        {/* <StatCard label="Current Rate" value={`${selectedItem.std}`} secondaryValue={undefined} /> */}
                                        <StatCard
                                            label="Total Purchased"
                                            value={purchaseTotals.totalQty}
                                            secondaryValue={undefined}
                                        />
                                        <StatCard
                                            label="Total Sold"
                                            value={salesTotals.totalQty}
                                            secondaryValue={undefined}
                                        />
                                    </div>
                                </div>

                                {/* Search Bar */}
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                        <svg className="h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                                            <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
                                        </svg>
                                    </div>
                                    <input
                                        type="text"
                                        placeholder={
                                            transactionType === 'sales' ? "Search invoices..." :
                                                transactionType === 'purchases' ? "Search purchase entries..." :
                                                    "Search all transactions..."
                                        }
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        className="block w-full pl-10 pr-4 py-3 border border-gray-200 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>

                                {/* Results Table */}
                                <div className="bg-white rounded-lg shadow overflow-hidden border border-gray-100">
                                    {loading ? (
                                        <div className="flex justify-center items-center py-12">
                                            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-indigo-500"></div>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="overflow-x-auto overflow-y-scroll h-[30rem]">
                                                {transactionType === 'sales' ? (
                                                    <SalesTable
                                                        filteredSales={filteredSales}
                                                        selectedItem={selectedItem}
                                                        saleTypeFilter={saleTypeFilter}
                                                    />
                                                ) : transactionType === 'purchases' ? (
                                                    <PurchasesTable
                                                        filteredPurchases={filteredPurchases}
                                                        selectedItem={selectedItem}
                                                    />
                                                ) : (
                                                    <CombinedTransactionsTable
                                                        transactions={combinedTransactions}
                                                        selectedItem={selectedItem}
                                                    />
                                                )}
                                            </div>

                                            {((transactionType === 'sales' && filteredSales.length > 0) ||
                                                (transactionType === 'purchases' && filteredPurchases.length > 0) ||
                                                (transactionType === 'all' && combinedTransactions.length > 0)) && (
                                                    <div className="bg-gray-50 px-6 py-3 border-t border-gray-200">
                                                        <div className="flex justify-between items-center">
                                                            <div className="text-sm text-gray-500">
                                                                Showing <span className="font-medium">
                                                                    {transactionType === 'sales' ? filteredSales.length :
                                                                        transactionType === 'purchases' ? filteredPurchases.length :
                                                                            combinedTransactions.length}
                                                                </span> results
                                                            </div>
                                                            <div className="flex items-center gap-4">
                                                                <button
                                                                    onClick={() => {
                                                                        const data = {
                                                                            transactions: transactionType === 'sales' ? filteredSales :
                                                                                transactionType === 'purchases' ? filteredPurchases :
                                                                                    combinedTransactions,
                                                                            selectedItem,
                                                                            transactionType,
                                                                            totals: transactionType === 'sales' ? salesTotals :
                                                                                transactionType === 'purchases' ? purchaseTotals :
                                                                                    combinedTotals
                                                                        };
                                                                        setPrintData(data);
                                                                        setTimeout(handlePrint, 100); // Small delay to ensure state is updated
                                                                    }}
                                                                    className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 flex items-center gap-2"
                                                                >
                                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                                                        <path fillRule="evenodd" d="M5 4v3H4a2 2 0 00-2 2v3a2 2 0 002 2h1v2a2 2 0 002 2h6a2 2 0 002-2v-2h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a2 2 0 00-2-2H7a2 2 0 00-2 2zm8 0H7v3h6V4zm0 8H7v4h6v-4z" clipRule="evenodd" />
                                                                    </svg>
                                                                    Print Report
                                                                </button>
                                                                
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                        </>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Item Selection Modal */}
            {showItemModal && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[80vh] flex flex-col">
                        <div className="p-4 border-b border-gray-200">
                            <div className="flex justify-between items-center">
                                <h3 className="text-lg font-medium text-gray-900">Select Product</h3>
                                <button
                                    onClick={() => {
                                        setShowItemModal(false);
                                        setItemSearchTerm('');
                                    }}
                                    className="text-gray-400 hover:text-gray-500"
                                >
                                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                </button>
                            </div>
                            <div className="mt-2 relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <svg className="h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                                        <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
                                    </svg>
                                </div>
                                <input
                                    type="text"
                                    placeholder="Search products... (Use ↑↓ arrows to navigate, Enter to select, Esc to close)"
                                    value={itemSearchTerm}
                                    onChange={(e) => setItemSearchTerm(e.target.value)}
                                    className="block w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                    autoFocus
                                />
                            </div>
                        </div>
                        <div className="overflow-y-auto flex-1">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50 sticky top-0">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Item</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Size</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Stock</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Rate</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {filteredItems.length > 0 ? (
                                        filteredItems.map((item) => (
                                            <tr key={item._id} className="hover:bg-gray-50">
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                                                    {item.name}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {item.company}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {item.type}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {item.width}x{item.height} {item.gm}gm
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {item.qty}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {item.std}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    <button
                                                        onClick={() => {
                                                            setSelectedItem(item);
                                                            setShowItemModal(false);
                                                            setItemSearchTerm('');
                                                        }}
                                                        className="text-indigo-600 hover:text-indigo-900 font-medium"
                                                    >
                                                        Select
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={7} className="px-6 py-4 text-center text-sm text-gray-500">
                                                {items.length === 0 ? 'Loading products...' : 'No products found'}
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <div className="p-4 border-t border-gray-200 bg-gray-50">
                            <div className="flex justify-between items-center">
                                <span className="text-sm text-gray-500">
                                    {filteredItems.length} items
                                </span>
                                <button
                                    onClick={() => {
                                        setShowItemModal(false);
                                        setItemSearchTerm('');
                                    }}
                                    className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div style={{ position: 'fixed', left: '-10000px', top: 'auto', width: '1px', height: '1px', overflow: 'hidden' }}>
                <div ref={printableRef}>
                    {printData && (
                        <PrintableItemActivity
                            transactions={printData.transactions || []}
                            selectedItem={printData.selectedItem || null}
                            salesTotals={salesTotals || null}
                            purchaseTotals={purchaseTotals || null}
                            transactionType={printData.transactionType || null}
                            totals={printData.totals || null}
                        />
                    )}
                </div>
            </div>

        </div>
    );
};



const PrintableItemActivity = React.forwardRef(({
    transactions,
    selectedItem,
    totals,
    transactionType,
    salesTotals,
    purchaseTotals
}: any, ref: any) => {
    
    return (
        <div ref={ref} className="p-4 font-sans text-xs">
            {/* Print-specific styles */}
            <style>
                {`
          @page {
            size: A4 portrait;
            margin: 0.5cm;
          }
          body {
            font-family: Arial, sans-serif;
            font-size: 12px;
            line-height: 1.3;
          }
          .header {
            border-bottom: 1px solid #eee;
            padding-bottom: 0.5rem;
            margin-bottom: 0.75rem;
          }
          .item-info {
            background-color: #f8fafc;
            border-radius: 0.25rem;
            padding: 0.5rem;
            margin-bottom: 0.75rem;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 0.75rem;
            font-size: 11px;
          }
          th {
            background-color: #f1f5f9;
            text-align: left;
            padding: 0.25rem 0.5rem;
            font-weight: 600;
            border: 1px solid #e2e8f0;
          }
          td {
            padding: 0.25rem 0.5rem;
            border: 1px solid #e2e8f0;
          }
          .text-right {
            text-align: right;
          }
          .text-center {
            text-align: center;
          }
          .totals {
            margin-top: 0.75rem;
            padding-top: 0.5rem;
            border-top: 1px solid #eee;
          }
          .footer {
            margin-top: 1rem;
            font-size: 0.65rem;
            color: #64748b;
          }
          .type-sale {
            background-color: #dbeafe;
            color: #1e40af;
            padding: 0.1rem 0.3rem;
            border-radius: 0.15rem;
            font-weight: 500;
            font-size: 10px;
          }
          .type-purchase {
            background-color: #ede9fe;
            color: #5b21b6;
            padding: 0.1rem 0.3rem;
            border-radius: 0.15rem;
            font-weight: 500;
            font-size: 10px;
          }
          .info-grid {
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 0.5rem;
          }
          .info-item {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
        `}
            </style>

            {/* Header */}
            <div className="header">
                <h1 className="text-lg font-bold text-center text-gray-800 mb-1">
                    {selectedItem?.name} Activity Report
                </h1>
                <p className="text-center text-gray-600 text-xs">
                    {new Date().toLocaleDateString('en-US', {
                        weekday: 'short',
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric'
                    })}
                </p>
            </div>

            {/* Item Information */}
            <div className="item-info">
                <div className="info-grid">
                    <div className="info-item">
                        <p className="font-medium text-gray-500">Company</p>
                        <p className="font-semibold truncate">{selectedItem?.company || '-'}</p>
                    </div>
                    <div className="info-item">
                        <p className="font-medium text-gray-500">Type</p>
                        <p className="font-semibold truncate">{selectedItem?.type || '-'}</p>
                    </div>
                    <div className="info-item">
                        <p className="font-medium text-gray-500">Size</p>
                        <p className="font-semibold">
                            {selectedItem?.width}x{selectedItem?.height} {selectedItem?.gm}gsm
                        </p>
                    </div>
                    <div className="info-item">
                        <p className="font-medium text-gray-500">Current Stock</p>
                        <p className="font-semibold">{selectedItem?.qty || '0'}</p>
                    </div>
                    
                        <div className="info-item">
                            <p className="font-medium text-gray-500">Sold</p>
                            <p className="font-semibold">
                                {salesTotals.totalQty || '0'}
                            </p>
                        </div>
                        <div className="info-item">
                            <p className="font-medium text-gray-500">Purchased</p>
                            <p className="font-semibold">
                                {purchaseTotals.totalQty || '0'}   
                            </p>
                        </div>
                    
                </div>
            </div>

            {/* Report Period */}
            <div className="mb-2">
                <h2 className="text-sm font-semibold text-gray-700">
                    {transactionType === 'sales' ? 'Sales Transactions' :
                        transactionType === 'purchases' ? 'Purchase Transactions' :
                            'All Transactions'} ({transactions.length})
                </h2>
            </div>

            {/* Transactions Table */}
            <table>
                <thead>
                    <tr>
                        <th className="text-center" style={{ width: '40px' }}>Type</th>
                        <th style={{ width: '80px' }}>Ref #</th>
                        <th style={{ width: '70px' }}>Date</th>
                        <th>Party</th>
                        <th className="text-right" style={{ width: '50px' }}>Qty</th>
                        {/* <th className="text-right" style={{ width: '60px' }}>Rate</th> */}
                        {/* <th className="text-right" style={{ width: '70px' }}>Amount</th> */}
                        <th style={{ width: '80px' }}>Details</th>
                    </tr>
                </thead>
                <tbody>
                    {transactions.map((transaction, index) => {
                        const item = transaction.items?.find(i => i._id === selectedItem?._id);
                        const isPurchase = transaction.type === 'purchase';

                        return (
                            <tr key={`${transaction.type}-${transaction._id}-${index}`}>
                                <td className="text-center">
                                    <span className={isPurchase ? 'type-purchase' : 'type-sale'}>
                                        {isPurchase ? 'PUR' : 'SALE'}
                                    </span>
                                </td>
                                <td className="truncate">
                                    {isPurchase ? transaction.invoiceNo : `#${transaction.invoiceNumber}`}
                                </td>
                                <td>
                                    {new Date(transaction.date).toLocaleDateString('en-US', {
                                        month: 'short',
                                        day: 'numeric',
                                        year: '2-digit'
                                    })}
                                </td>
                                <td className="truncate">
                                    {isPurchase ? transaction.purchaserName : transaction.customerName}
                                </td>
                                <td className="text-right">
                                    {isPurchase ? item?.quantity || '-' : item?.qty || '-'}
                                </td>
                                {/* <td className="text-right">
                                    {item?.rate ? `${item.rate.toFixed(2)}` : '-'}
                                </td> */}
                                {/* <td className="text-right">
                                    {isPurchase
                                        ? (item?.quantity && item.rate ? `${(item.quantity * item.rate).toFixed(2)}` : '-')
                                        : (item?.amount ? `${item.amount.toFixed(2)}` : '-')}
                                </td> */}
                                <td className="truncate">
                                    {isPurchase
                                        ? transaction.remarks || '-'
                                        : transaction.saleType?.toUpperCase()}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>

            {/* Footer */}
            <div className="footer text-center">
                <p>Printed on {new Date().toLocaleDateString()} at {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
            </div>
        </div>
    );
});
// Sales Table Component
const SalesTable = ({ filteredSales, selectedItem, saleTypeFilter }) => {
    return (
        <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
                <tr>
                    <TableHeader>Type</TableHeader>
                    <TableHeader>Invoice</TableHeader>
                    <TableHeader>Date</TableHeader>
                    <TableHeader>Customer</TableHeader>
                    <TableHeader>Qty</TableHeader>
                    <TableHeader>Sale Type</TableHeader>
                </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
                {filteredSales.length > 0 ? (
                    filteredSales.map(sale => {
                        const item = sale.items.find(i => i._id === selectedItem?._id);
                        return (
                            <tr key={sale._id} className="hover:bg-gray-50">
                                <TableCell>
                                    <span className="px-2 py-1 inline-flex text-xs leading-4 font-medium rounded-full bg-blue-100 text-blue-800">
                                        Sale
                                    </span>
                                </TableCell>
                                <TableCell>
                                    <span className="font-medium text-indigo-600">#{sale.invoiceNumber}</span>
                                </TableCell>
                                <TableCell>
                                    {new Date(sale.date).toLocaleDateString('en-US', {
                                        month: 'short',
                                        day: 'numeric',
                                        year: 'numeric'
                                    })}
                                </TableCell>
                                <TableCell className="max-w-xs truncate">
                                    {sale.customerName}
                                </TableCell>
                                <TableCell>{item?.qty || '-'}</TableCell>
                                <TableCell>
                                    <span className={`px-2 py-1 inline-flex text-xs leading-4 font-medium rounded-full ${sale.saleType === 'cash'
                                        ? 'bg-green-100 text-green-800'
                                        : 'bg-amber-100 text-amber-800'
                                        }`}>
                                        {sale.saleType.charAt(0).toUpperCase() + sale.saleType.slice(1)}
                                    </span>
                                </TableCell>
                            </tr>
                        );
                    })
                ) : (
                    <tr>
                        <td colSpan={8} className="px-6 py-12 text-center">
                            <div className="flex flex-col items-center justify-center text-gray-400">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                                <p className="text-lg font-medium text-gray-500">No matching invoices found</p>
                                <p className="text-sm mt-1">Try adjusting your search or filters</p>
                            </div>
                        </td>
                    </tr>
                )}
            </tbody>
        </table>
    );
};

// Purchases Table Component
const PurchasesTable = ({ filteredPurchases, selectedItem }) => {
    return (
        <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
                <tr>
                    <TableHeader>Type</TableHeader>
                    <TableHeader>Invoice</TableHeader>
                    <TableHeader>Date</TableHeader>
                    <TableHeader>Supplier</TableHeader>
                    <TableHeader>Qty</TableHeader>
                    <TableHeader>Remarks</TableHeader>
                </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
                {filteredPurchases.length > 0 ? (
                    filteredPurchases.map(purchase => {
                        const item = purchase.items.find(i => i._id === selectedItem?._id);
                        return (
                            <tr key={purchase._id} className="hover:bg-gray-50">
                                <TableCell>
                                    <span className="px-2 py-1 inline-flex text-xs leading-4 font-medium rounded-full bg-purple-100 text-purple-800">
                                        Purchase
                                    </span>
                                </TableCell>
                                <TableCell>
                                    <span className="font-medium text-indigo-600">{purchase.invoiceNo}</span>
                                </TableCell>
                                <TableCell>
                                    {new Date(purchase.date).toLocaleDateString('en-US', {
                                        month: 'short',
                                        day: 'numeric',
                                        year: 'numeric'
                                    })}
                                </TableCell>
                                <TableCell className="max-w-xs truncate">
                                    {purchase.purchaserName}
                                </TableCell>
                                <TableCell>{item?.quantity || '-'}</TableCell>
                                <TableCell className="max-w-xs truncate">
                                    {purchase.remarks || '-'}
                                </TableCell>
                            </tr>
                        );
                    })
                ) : (
                    <tr>
                        <td colSpan={8} className="px-6 py-12 text-center">
                            <div className="flex flex-col items-center justify-center text-gray-400">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                                <p className="text-lg font-medium text-gray-500">No matching purchase entries found</p>
                                <p className="text-sm mt-1">Try adjusting your search or filters</p>
                            </div>
                        </td>
                    </tr>
                )}
            </tbody>
        </table>
    );
};

// Combined Transactions Table Component
const CombinedTransactionsTable = ({ transactions, selectedItem }) => {
    return (
        <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
                <tr>
                    <TableHeader>Type</TableHeader>
                    <TableHeader>Ref #</TableHeader>
                    <TableHeader>Date</TableHeader>
                    <TableHeader>Party</TableHeader>
                    <TableHeader>Before</TableHeader>
                    <TableHeader>Change</TableHeader>
                    <TableHeader>After</TableHeader>
                    <TableHeader>Details</TableHeader>
                </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
                {transactions.length > 0 ? (
                    transactions.map(transaction => {
                        const item = transaction.items?.find(i => i._id === selectedItem?._id);
                        const isPurchase = transaction.type === 'purchase';
                        const isOpening = transaction.type === 'opening';

                        return (
                            <tr key={`${transaction.type}-${transaction._id}`} className="hover:bg-gray-50">
                                <TableCell>
                                    <span className={`px-2 py-1 inline-flex text-xs leading-4 font-medium rounded-full ${isPurchase
                                        ? 'bg-purple-100 text-purple-800'
                                        : 'bg-blue-100 text-blue-800'
                                        }`}>
                                    {isOpening ? 'Initial Stock' : isPurchase ? 'Purchase' : 'Sale'}
                                    </span>
                                </TableCell>
                                <TableCell>
                                    <span className="font-medium text-indigo-600">
                                        {isOpening ? '-' : isPurchase ? transaction.invoiceNo : `#${transaction.invoiceNumber}`}
                                    </span>
                                </TableCell>
                                <TableCell>
                                    {new Date(transaction.date).toLocaleDateString('en-US', {
                                        month: 'short',
                                        day: 'numeric',
                                        year: 'numeric'
                                    })}
                                </TableCell>
                                <TableCell className="max-w-xs truncate">
                                    {isOpening ? 'Opening stock' : isPurchase ? transaction.purchaserName : transaction.customerName}
                                </TableCell>
                                <TableCell>
                                    {transaction.quantityBefore}
                                </TableCell>
                                <TableCell className={transaction.quantityChange >= 0 ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>
                                    {transaction.quantityChange > 0 ? '+' : ''}{transaction.quantityChange}
                                </TableCell>
                                <TableCell>{transaction.quantityAfter}</TableCell>
                                <TableCell className="max-w-xs truncate">
                                    {isOpening ? 'Product added to inventory' : isPurchase
                                        ? transaction.remarks || '-'
                                        : (
                                            <span className={`px-2 py-1 inline-flex text-xs leading-4 font-medium rounded-full ${transaction.saleType === 'cash'
                                                ? 'bg-green-100 text-green-800'
                                                : 'bg-amber-100 text-amber-800'
                                                }`}>
                                                {transaction.saleType.charAt(0).toUpperCase() + transaction.saleType.slice(1)}
                                            </span>
                                        )}
                                </TableCell>
                            </tr>
                        );
                    })
                ) : (
                    <tr>
                        <td colSpan={8} className="px-6 py-12 text-center">
                            <div className="flex flex-col items-center justify-center text-gray-400">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                                <p className="text-lg font-medium text-gray-500">No matching transactions found</p>
                                <p className="text-sm mt-1">Try adjusting your search or filters</p>
                            </div>
                        </td>
                    </tr>
                )}
            </tbody>
        </table>
    );
};

// Reusable Components
const FilterPill = ({ active, onClick, label }) => (
    <button
        onClick={onClick}
        className={`text-xs py-1 px-2 rounded-full transition-colors ${active
            ? 'bg-indigo-600 text-white'
            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
    >
        {label}
    </button>
);

const StatCard = ({ label, value, secondaryValue }) => (
    <div className="p-3 bg-gray-50 rounded-lg">
        <p className="text-xs font-medium text-gray-500">{label}</p>
        <p className="mt-1 text-lg font-semibold text-gray-800">{value}</p>
        {secondaryValue && (
            <p className="text-xs text-gray-500 mt-1">{secondaryValue}</p>
        )}
    </div>
);

const TableHeader = ({ children }) => (
    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
        {children}
    </th>
);

const TableCell = ({ children, className = '' }) => (
    <td className={`px-6 py-4 whitespace-nowrap text-sm text-gray-500 ${className}`}>
        {children}
    </td>
);

export default ItemActivity;
