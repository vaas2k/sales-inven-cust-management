import React, { useEffect, useState } from 'react'

interface Sale {
    _id: string;
    invoiceNumber: number;
    customerId?: string;
    customerName?: string;
    saleType: 'cash' | 'loan';
    items: {
        name: string;
        width: number;
        height: number;
        gm: number;
        company: string;
        type: string;
        qty: number;
        std: number;
        rate: number;
        amount: number;
    }[];
    loadingCost: number;
    total: number;
    date: string;
}

interface EditSaleModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSelectSale: (sale: Sale) => void;
}

const EditSaleModal: React.FC<EditSaleModalProps> = ({ isOpen, onClose, onSelectSale }) => {
    const [sales, setSales] = useState<Sale[]>([]);
    const [filteredSales, setFilteredSales] = useState<Sale[]>([]);
    const [timeRange, setTimeRange] = useState('today');
    const [dateFilter, setDateFilter] = useState({
        startDate: '',
        endDate: ''
    });
    const [isLoading, setIsLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    // Fetch all sales data
    const fetchSales = async () => {
        setIsLoading(true);
        try {
            const data = await window.ipc.invoke('get-invoices');
            setSales(data);
            setFilteredSales(data);
        } catch (err) {
            console.error('Failed to fetch sales:', err);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen) {
            fetchSales();
        }
    }, [isOpen])

    // Utility to check if two dates fall on the same calendar day (local time)
    const isSameDay = (d1: Date, d2: Date) =>
        d1.getFullYear() === d2.getFullYear() &&
        d1.getMonth() === d2.getMonth() &&
        d1.getDate() === d2.getDate();

    useEffect(() => {
        let filtered = [...sales];

        // 1. Time Range Filter (Today, This Week, This Month)
        const today = new Date();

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

        // 2. Date Range Filter
        if (dateFilter.startDate && dateFilter.endDate) {
            const start = new Date(dateFilter.startDate);
            const end = new Date(dateFilter.endDate);
            end.setHours(23, 59, 59, 999); // include entire end day

            filtered = filtered.filter(sale => {
                const saleDate = new Date(sale.date);
                return saleDate >= start && saleDate <= end;
            });
        }

        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(sale =>
                sale.invoiceNumber.toString().includes(query)
            );
        }

        setFilteredSales(filtered);
    }, [sales, timeRange, dateFilter, searchQuery]);

    const isCurrentWeekSelected = () => {
        const today = new Date();
        const startOfWeek = new Date(today);
        startOfWeek.setDate(today.getDate() - today.getDay());
        const endOfWeek = new Date(today);
        endOfWeek.setDate(today.getDate() - today.getDay() + 6);

        return (
            dateFilter.startDate === startOfWeek.toISOString().split('T')[0] &&
            dateFilter.endDate === endOfWeek.toISOString().split('T')[0]
        );
    };

    const isCurrentMonthSelected = () => {
        const today = new Date();
        const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);

        return (
            dateFilter.startDate === startOfMonth.toISOString().split('T')[0] &&
            dateFilter.endDate === endOfMonth.toISOString().split('T')[0]
        );
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden w-full max-w-6xl max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className="p-4 border-b border-gray-200 flex justify-between items-center bg-gray-50">
                    <h2 className="text-xl font-semibold text-gray-800">Select Sale to Edit</h2>
                    <button 
                        onClick={onClose}
                        className="text-gray-500 hover:text-gray-700 p-1 rounded-full hover:bg-gray-100"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Content */}
                <div className="overflow-y-auto flex-1 p-6">
                    {/* Filters Section */}
                    <div className="mb-6">
                        <div className="flex flex-col gap-4">
                            <div className="flex flex-wrap gap-2">
                                {/* Quick Date Filters */}
                                <button
                                    onClick={() => {
                                        const today = new Date();
                                        const yyyy = today.getFullYear();
                                        const mm = String(today.getMonth() + 1).padStart(2, '0');
                                        const dd = String(today.getDate()).padStart(2, '0');
                                        const localDateStr = `${yyyy}-${mm}-${dd}`;
                                        setDateFilter({ startDate: localDateStr, endDate: localDateStr });
                                    }}
                                    className={`px-3 py-1.5 rounded-md flex items-center gap-2 transition-all shadow-sm hover:shadow-md active:scale-95 text-sm font-medium ${dateFilter.startDate === new Date().toISOString().split('T')[0] && dateFilter.startDate === dateFilter.endDate
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                                        }`}
                                >
                                    Today
                                </button>

                                <button
                                    onClick={() => {
                                        const today = new Date();
                                        const startOfWeek = new Date(today);
                                        startOfWeek.setDate(today.getDate() - today.getDay());
                                        const endOfWeek = new Date(today);
                                        endOfWeek.setDate(today.getDate() - today.getDay() + 6);

                                        setDateFilter({
                                            startDate: startOfWeek.toISOString().split('T')[0],
                                            endDate: endOfWeek.toISOString().split('T')[0]
                                        });
                                    }}
                                    className={`px-3 py-1.5 rounded-md flex items-center gap-2 transition-all shadow-sm hover:shadow-md active:scale-95 text-sm font-medium ${isCurrentWeekSelected()
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                                        }`}
                                >
                                    This Week
                                </button>

                                <button
                                    onClick={() => {
                                        const today = new Date();
                                        const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
                                        const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);

                                        setDateFilter({
                                            startDate: startOfMonth.toISOString().split('T')[0],
                                            endDate: endOfMonth.toISOString().split('T')[0]
                                        });
                                    }}
                                    className={`px-3 py-1.5 rounded-md flex items-center gap-2 transition-all shadow-sm hover:shadow-md active:scale-95 text-sm font-medium ${isCurrentMonthSelected()
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                                        }`}
                                >
                                    This Month
                                </button>
                            </div>

                            {/* Date Range Picker */}
                            <div className="flex flex-col sm:flex-row items-center gap-3">
                                <div className="flex items-center gap-2 w-full sm:w-auto">
                                    <label className="text-sm font-medium text-gray-700 whitespace-nowrap">From:</label>
                                    <input
                                        type="date"
                                        value={dateFilter.startDate}
                                        max={dateFilter.endDate}
                                        onChange={(e) => setDateFilter({ ...dateFilter, startDate: e.target.value })}
                                        className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:ring-blue-500 focus:border-blue-500 w-full"
                                    />
                                </div>
                                <div className="flex items-center gap-2 w-full sm:w-auto">
                                    <label className="text-sm font-medium text-gray-700 whitespace-nowrap">To:</label>
                                    <input
                                        type="date"
                                        value={dateFilter.endDate}
                                        min={dateFilter.startDate}
                                        onChange={(e) => setDateFilter({ ...dateFilter, endDate: e.target.value })}
                                        className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:ring-blue-500 focus:border-blue-500 w-full"
                                    />
                                </div>
                                {/* Search Input */}
                                <div className="flex items-center gap-2 w-full">
                                    <div className="relative flex-grow">
                                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                            <svg className="h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                                                <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
                                            </svg>
                                        </div>
                                        <input
                                            type="text"
                                            placeholder="Search by invoice number..."
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                                        />
                                        {searchQuery && (
                                            <button
                                                onClick={() => setSearchQuery('')}
                                                className="absolute inset-y-0 right-0 pr-3 flex items-center"
                                            >
                                                <svg className="h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                                                </svg>
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <button
                                    onClick={() => { setDateFilter({ startDate: '', endDate: '' }); setSearchQuery(''); }}
                                    className="text-sm text-blue-600 hover:text-blue-800 whitespace-nowrap px-3 py-1.5 hover:bg-blue-50 rounded-md transition-colors"
                                >
                                    Clear Dates
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Table Section */}
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invoice #</th>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Customer</th>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Items</th>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {filteredSales.length > 0 ? (
                                    filteredSales.map((sale) => (
                                        <tr key={sale._id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{sale.invoiceNumber}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {new Date(sale.date).toLocaleDateString('en-US', {
                                                    year: 'numeric',
                                                    month: 'short',
                                                    day: 'numeric'
                                                })}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full capitalize ${sale.saleType === 'cash'
                                                    ? 'bg-green-100 text-green-800'
                                                    : 'bg-blue-100 text-blue-800'
                                                    }`}>
                                                    {sale.saleType}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {sale.customerName || 'Walk-in Customer'}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                {sale.items.length} {sale.items.length === 1 ? 'item' : 'items'}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                                                Rs. {sale.total.toLocaleString('en-IN')}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                                <button
                                                    onClick={() => {
                                                        onSelectSale(sale);
                                                        onClose();
                                                    }}
                                                    className="text-blue-600 hover:text-blue-900 px-2 py-1 rounded hover:bg-blue-50 transition-colors"
                                                >
                                                    Select
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={7} className="px-6 py-8 text-center">
                                            <div className="flex flex-col items-center justify-center text-gray-400">
                                                <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                                </svg>
                                                <p className="text-sm font-medium text-gray-500">
                                                    {sales.length === 0 ? 'No sales records found.' : 'No sales match your filters.'}
                                                </p>
                                                {sales.length > 0 && (
                                                    <button
                                                        onClick={() => setDateFilter({ startDate: '', endDate: '' })}
                                                        className="mt-2 text-sm text-blue-600 hover:text-blue-800"
                                                    >
                                                        Clear filters
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-4 border-t border-gray-200 bg-gray-50 flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 transition-colors"
                    >
                        Cancel
                    </button>
                </div>
            </div>
        </div>
    )
}

export default EditSaleModal;