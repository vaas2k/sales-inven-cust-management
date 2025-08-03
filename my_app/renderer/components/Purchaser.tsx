import React, { useMemo, useState, useEffect } from 'react';

const Purchaser = () => {
    // State for items and suppliers
    const [items, setItems] = useState([]);
    const [suppliers, setSuppliers] = useState([]);
    const [ledgerEntries, setLedgerEntries] = useState([]);
    const [loading, setLoading] = useState(false);
    const [showAllTransactionsModal, setShowAllTransactionsModal] = useState(false);
    const [transactionSearchTerm, setTransactionSearchTerm] = useState('');
    const [selectedTransaction, setSelectedTransaction] = useState(null);
    const [isEditing, setIsEditing] = useState(false);

    // Selection states
    const [selectedItem, setSelectedItem] = useState(null);
    const [selectedSupplier, setSelectedSupplier] = useState(null);

    // Search and modal states
    const [itemSearchTerm, setItemSearchTerm] = useState('');
    const [supplierSearchTerm, setSupplierSearchTerm] = useState('');
    const [showItemModal, setShowItemModal] = useState(false);
    const [showSupplierModal, setShowSupplierModal] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [showPayments, setShowPayments] = useState<Record<string, boolean>>({});

    // New entry state
    const [newEntry, setNewEntry] = useState({
        purchaserName: '',
        date: new Date().toISOString().split('T')[0],
        invoiceNo: '',
        items: [],
        totalAmount: 0,
        amountPaid: 0,
        remainingBalance: 0,
        remarks: ''
    });

    // Filter items and suppliers
    const filteredItems = useMemo(() => {
        if (!itemSearchTerm) return items;
        const term = itemSearchTerm.toLowerCase();
        return items.filter(item =>
            item.name.toLowerCase().includes(term) ||
            item.company.toLowerCase().includes(term) ||
            `${item.width}x${item.height} ${item.gm}`.toLowerCase().includes(term)
        );
    }, [items, itemSearchTerm]);

    const filteredSuppliers = useMemo(() => {
        if (!supplierSearchTerm) return suppliers;
        const term = supplierSearchTerm.toLowerCase();
        return suppliers.filter(supplier =>
            supplier.name.toLowerCase().includes(term) ||
            supplier.company.toLowerCase().includes(term) ||
            supplier.phone.toLowerCase().includes(term)
        );
    }, [suppliers, supplierSearchTerm]);

    const getPaymentsForInvoice = (invoiceNo: string) => {
        return ledgerEntries
            .filter(e => !e.deleted && e.type === 'payment' && e.invoiceNo === invoiceNo)
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    };


    const filteredTransactions = useMemo(() => {
        if (!searchQuery) {
            return ledgerEntries
                .filter(e => !e.deleted && e.type === 'purchase')//@ts-ignore
                .sort((a, b) => new Date(b.date) - new Date(a.date));
        }

        const term = searchQuery.toLowerCase();
        return ledgerEntries.filter(entry =>
            !entry.deleted &&
            (
                entry.purchaserName?.toLowerCase().includes(term) ||
                entry.invoiceNo?.toLowerCase().includes(term) ||
                entry.remarks?.toLowerCase().includes(term)
            )
        );
    }, [ledgerEntries, searchQuery]);



    // Fetch data on mount
    useEffect(() => {
        const fetchData = async () => {
            try {
                setLoading(true);
                const [itemsResponse, suppliersResponse, ledgerResponse] = await Promise.all([
                    window.ipc.invoke('get-stock-products'),
                    window.ipc.invoke('get-suppliers'),
                    window.ipc.invoke('get-all-ledger-entries')
                ]);
                setItems(itemsResponse);
                setSuppliers(suppliersResponse);
                setLedgerEntries(ledgerResponse);

                const nextInvoiceNo = await window.ipc.invoke('get-next-ledger-invoice-number');
                setNewEntry(prev => ({ ...prev, invoiceNo: nextInvoiceNo.toString() }));
            } catch (error) {
                console.error('Error fetching data:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, []);

    // Update the remaining balance calculation effect
    useEffect(() => {
        setNewEntry(prev => ({
            ...prev,
            remainingBalance: Math.max(0, prev.totalAmount - (prev.amountPaid || 0))
        }));
    }, [newEntry.totalAmount, newEntry.amountPaid]);

    // Modified payment amount handlers
    const handleAmountPaidChange = (e) => {
        const paidValue = Number(e.target.value) || 0;
        const total = newEntry.totalAmount || 0;

        setNewEntry(prev => ({
            ...prev,
            amountPaid: Math.min(paidValue, total), // Can't pay more than total
            remainingBalance: Math.max(0, total - paidValue)
        }));
    };

    // Calculation function - now uses the item's rate instead of std
    const calculateItemAmount = (item) => {
        if (!item.width || !item.height || !item.gm || !item.rate || !item.quantity) return 0;

        const base = item.type === 'paper' ? 3100 : 15500;
        const paperSize = (item.width * item.height * item.gm) / base;
        const amount = (paperSize * item.rate) * item.quantity;
        return Math.round(amount);
    };

    // Modified addItemToEntry - initializes with the std as the default rate
    const addItemToEntry = (item) => {
        if (!item) return;

        setNewEntry(prev => {
            const newItem = {
                ...item,
                quantity: 1,
                rate: item.std || 0, // Use std as the initial rate
                amount: calculateItemAmount({
                    ...item,
                    quantity: 1,
                    rate: item.std || 0 // Use std as the initial rate
                })
            };

            const newItems = [...prev.items, newItem];
            const newTotal = newItems.reduce((sum, item) => sum + item.amount, 0);

            return {
                ...prev,
                items: newItems,
                totalAmount: newTotal,
                remainingBalance: newTotal - prev.amountPaid
            };
        });
    };

    // Enhanced updateItem - properly handles rate changes
    const updateItem = (index, field, value) => {
        setNewEntry(prev => {
            const newItems = [...prev.items];
            const itemToUpdate = newItems[index];

            // Update the changed field
            const updatedItem = {
                ...itemToUpdate,
                [field]: ['quantity', 'rate'].includes(field) ? Number(value) : value
            };

            // Always recalculate amount when quantity, rate, or dimensions change
            if (['quantity', 'rate', 'width', 'height', 'gm', 'type'].includes(field)) {
                updatedItem.amount = calculateItemAmount(updatedItem);
            }

            newItems[index] = updatedItem;

            const newTotal = newItems.reduce((sum, item) => sum + item.amount, 0);

            return {
                ...prev,
                items: newItems,
                totalAmount: newTotal,
                remainingBalance: newTotal - prev.amountPaid
            };
        });
    };

    // Remove item from entry
    const removeItem = (index) => {
        setNewEntry(prev => {
            const newItems = [...prev.items];
            newItems.splice(index, 1);

            const newTotal = newItems.reduce((sum, item) => sum + Number(item.amount), 0);

            return {
                ...prev,
                items: newItems,
                totalAmount: newTotal,
                remainingBalance: newTotal - prev.amountPaid
            };
        });
    };

    // Submit new ledger entry
    const submitLedgerEntry = async () => {
        if (!selectedSupplier || newEntry.items.length === 0) {
            await window.ipc.invoke('show-notification', {
                title: 'Failure',
                message: 'Please select a supplier and add items to the entry.',
            });
            return;
        }

        try {
            //@ts-ignore
            if (isEditing && newEntry._id) {
                // Use the new update function for edits
                await updateLedgerEntry(newEntry);

                // Reset form after successful update
                const nextInvoiceNo = await window.ipc.invoke('get-next-ledger-invoice-number');
                setNewEntry({
                    purchaserName: '',
                    date: new Date().toISOString().split('T')[0],
                    invoiceNo: nextInvoiceNo.toString(),
                    items: [],
                    totalAmount: 0,
                    amountPaid: 0,
                    remainingBalance: 0,
                    remarks: ''
                });
                setSelectedSupplier(null);
                setIsEditing(false);
            } else {
                // Handle new entry creation (existing code)
                const entryToSubmit = {
                    ...newEntry,
                    purchaserName: selectedSupplier.name,
                    supplierId: selectedSupplier._id,
                    debit: newEntry.totalAmount,
                    credit: newEntry.amountPaid,
                    type: 'purchase'
                };

                const newDoc = await window.ipc.invoke('add-ledger-entry', entryToSubmit);
                setLedgerEntries(prev => [...prev, newDoc]);

                // Reset form
                const nextInvoiceNo = await window.ipc.invoke('get-next-ledger-invoice-number');
                setNewEntry({
                    purchaserName: '',
                    date: new Date().toISOString().split('T')[0],
                    invoiceNo: nextInvoiceNo.toString(),
                    items: [],
                    totalAmount: 0,
                    amountPaid: 0,
                    remainingBalance: 0,
                    remarks: ''
                });
                setSelectedSupplier(null);

                await window.ipc.invoke('show-notification', {
                    title: 'Success',
                    message: 'Ledger entry saved successfully',
                });
            }
        } catch (error) {
            console.error('Error saving ledger entry:', error);
            await window.ipc.invoke('show-notification', {
                title: 'Failure',
                message: 'Failed to save ledger entry. Please try again.',
            });
        }
    };
    const canEditEntry = (entry: any | null | undefined): boolean => {
        if (!entry) return false;
        // Can't edit if any payment exists for this invoice
        const hasPayments = ledgerEntries.some(e =>
            e.invoiceNo === entry.invoiceNo &&
            e.type === 'payment' &&
            !e.deleted
        );
        return !hasPayments;
    };

    const canDeleteEntry = (entry: any): boolean => {
        // Payments can always be deleted (we'll handle balance updates separately)
        if (entry.type === 'payment') return true;

        // For purchase entries, can't delete if any payment exists
        const hasPayments = ledgerEntries.some(e =>
            e.invoiceNo === entry.invoiceNo &&
            e.type === 'payment' &&
            !e.deleted
        );
        return !hasPayments;
    };

    // Reset form to initial state
    const resetForm = async () => {
        const nextInvoiceNo = await window.ipc.invoke('get-next-ledger-invoice-number');
        setNewEntry({
            purchaserName: '',
            date: new Date().toISOString().split('T')[0],
            invoiceNo: nextInvoiceNo.toString(),
            items: [],
            totalAmount: 0,
            amountPaid: 0,
            remainingBalance: 0,
            remarks: ''
        });
        setSelectedSupplier(null);
        setIsEditing(false);
    };

    // In your Purchaser component, modify the delete function:
    const deleteLedgerEntry = async (id) => {


        const confirm = await window.ipc.invoke('confirm-dialog', {
            message: 'Are you sure you want to delete this entry? This action cannot be undone.'
        });

        if (!confirm) return;

        try {
            setLoading(true);
            const success = await window.ipc.invoke('delete-ledger-entry', id);
            if (success) {
                // Refresh data after deletion
                const [itemsResponse, suppliersResponse, ledgerResponse] = await Promise.all([
                    window.ipc.invoke('get-stock-products'),
                    window.ipc.invoke('get-suppliers'),
                    window.ipc.invoke('get-all-ledger-entries')
                ]);
                setItems(itemsResponse);
                setSuppliers(suppliersResponse);
                setLedgerEntries(ledgerResponse);

                if (selectedTransaction && selectedTransaction._id === id) {
                    closeTransactionDetails();
                }
                await window.ipc.invoke('show-notification', {
                    title: 'Success',
                    message: 'Ledger entry deleted successfully'
                });
            }
        } catch (error) {
            console.error('Error deleting ledger entry:', error);
            await window.ipc.invoke('show-notification', {
                title: 'Failure',
                message: 'Error deleting ledger entry',
            });
        } finally {
            setLoading(false);
        }
    };

    const deletePaymentEntry = async (paymentId: string) => {
        const confirm = await window.ipc.invoke('confirm-dialog', {
            message: 'Are you sure you want to delete this payment? This will update the supplier balance.'
        });

        if (!confirm) return;

        try {
            setLoading(true);
            const success = await window.ipc.invoke('delete-payment-entry', paymentId);
            if (success) {
                // Refresh data after deletion
                const ledgerResponse = await window.ipc.invoke('get-all-ledger-entries');
                setLedgerEntries(ledgerResponse);

                await window.ipc.invoke('show-notification', {
                    title: 'Success',
                    message: 'Payment deleted successfully'
                });
            }
        } catch (error) {
            console.error('Error deleting payment:', error);
            await window.ipc.invoke('show-notification', {
                title: 'Failure',
                message: 'Error deleting payment',
            });
        } finally {
            setLoading(false);
        }
    };
    // In your Purchaser component, modify the updateLedgerEntry function:
    const updateLedgerEntry = async (entryData) => {
        try {
            setLoading(true);

            // Prepare the data to be sent to the backend
            const updateData = {
                _id: entryData._id,
                purchaserName: selectedSupplier.name,
                supplierId: selectedSupplier._id,
                date: entryData.date,
                invoiceNo: entryData.invoiceNo,
                items: entryData.items.map(item => ({
                    _id: item._id,
                    name: item.name,
                    width: item.width,
                    height: item.height,
                    gm: item.gm,
                    company: item.company,
                    type: item.type,
                    quantity: item.quantity,
                    rate: item.rate,
                    amount: item.amount,
                    std: item.std
                })),
                debit: entryData.totalAmount,
                credit: entryData.amountPaid,
                remarks: entryData.remarks,
                type: 'purchase'
            };

            // Send the update request
            const updatedDoc = await window.ipc.invoke('update-purchase-entry', updateData);

            // Update the local state with the updated document
            setLedgerEntries(prev => prev.map(entry =>
                entry._id === updatedDoc._id ? updatedDoc : entry
            ));

            await window.ipc.invoke('show-notification', {
                title: 'Success',
                message: 'Purchase entry updated successfully'
            });

            return updatedDoc;
        } catch (error) {
            console.error('Error updating purchase entry:', error);
            await window.ipc.invoke('show-notification', {
                title: 'Failure',
                message: error.message || 'Failed to update purchase entry'
            });
            throw error;
        } finally {
            setLoading(false);
        }
    };

    // Edit ledger entry
    const editLedgerEntry = (entry) => {
        const supplier = suppliers.find(s => s._id === entry.supplierId);
        if (supplier) {
            setSelectedSupplier(supplier);
        }

        // Convert items to the format expected by the form
        const formattedItems = entry.items.map(item => ({
            _id: item._id,
            name: item.name,
            width: item.width,
            height: item.height,
            gm: item.gm,
            company: item.company,
            type: item.type,
            qty: item.qty,
            std: item.std,
            quantity: item.quantity || 1,
            rate: item.rate || item.std || 0,
            amount: item.amount || (item.quantity * (item.rate || item.std || 0))
        }));

        setNewEntry({ //@ts-ignore
            _id: entry._id,
            purchaserName: entry.purchaserName,
            date: entry.date.split('T')[0],
            invoiceNo: entry.invoiceNo,
            items: formattedItems,
            totalAmount: entry.debit || formattedItems.reduce((sum, item) => sum + item.amount, 0),
            amountPaid: entry.credit || 0,
            remainingBalance: (entry.debit || 0) - (entry.credit || 0),
            remarks: entry.remarks || '',
            supplierId: entry.supplierId
        });
        setIsEditing(true);
        setShowAllTransactionsModal(false);
    };


    // View transaction details
    const viewTransactionDetails = (transaction) => {
        setSelectedTransaction(transaction);
    };

    // Close transaction details
    const closeTransactionDetails = () => {
        setSelectedTransaction(null);
    };

    return (
        <div className="p-2 bg-gray-50 min-h-screen">
            <div className="max-w-7xl mx-auto">
                <h1 className="text-2xl font-bold text-gray-800 mb-3">Purchaser Ledger</h1>

                {/* Main Form Section */}
                <div className="bg-white rounded-lg shadow p-5 mb-3">
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl font-semibold text-gray-800">
                            {isEditing ? 'Edit Purchase Entry' : 'New Purchase Entry'}
                        </h2>
                        {isEditing && (
                            <button
                                onClick={resetForm}
                                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
                            >
                                Cancel Edit
                            </button>
                        )}
                    </div>

                    {/* Supplier Selection */}
                    <div className="mb-6">
                        <label className="block text-sm font-medium text-gray-700 mb-2">Supplier *</label>
                        <div className="flex items-center space-x-2">
                            <input
                                type="text"
                                placeholder={selectedSupplier ? selectedSupplier.name : "Select supplier..."}
                                readOnly
                                className="flex-1 p-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                            />
                            <button
                                onClick={() => setShowSupplierModal(true)}
                                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                                Select
                            </button>
                            {selectedSupplier && (
                                <button
                                    onClick={() => setSelectedSupplier(null)}
                                    className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500"
                                >
                                    Clear
                                </button>
                            )}
                        </div>
                        {selectedSupplier && (
                            <div className="mt-2 grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-xs text-gray-500">Company</p>
                                    <p className="text-sm font-medium">{selectedSupplier.company || '-'}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-gray-500">Phone</p>
                                    <p className="text-sm font-medium">{selectedSupplier.phone || '-'}</p>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Entry Details */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
                            <input
                                type="date"
                                value={newEntry.date}
                                onChange={(e) => setNewEntry({ ...newEntry, date: e.target.value })}
                                className="w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Invoice No *</label>
                            <input
                                type="text"
                                value={newEntry.invoiceNo}
                                onChange={(e) => setNewEntry({ ...newEntry, invoiceNo: e.target.value })}
                                className="w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Remarks</label>
                            <input
                                type="text"
                                value={newEntry.remarks}
                                onChange={(e) => setNewEntry({ ...newEntry, remarks: e.target.value })}
                                className="w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                            />
                        </div>
                    </div>

                    {/* Items Section */}
                    <div className="mb-6">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-medium text-gray-800">Items</h3>
                            <button
                                onClick={() => setShowItemModal(true)}
                                className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500"
                            >
                                Add Item
                            </button>
                        </div>

                        {newEntry.items.length > 0 ? (
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead className="bg-gray-50">
                                        <tr>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Item</th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Size</th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Qty</th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Std</th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"></th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-gray-200">
                                        {newEntry.items.map((item, index) => (
                                            <tr key={index} className="hover:bg-gray-50">
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <div className="text-sm font-medium text-gray-900">{item.name}</div>
                                                    <div className="text-sm text-gray-500">{item.company}</div>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                                    {item.width}x{item.height} {item.gm}gm
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={item.quantity || ''}
                                                        onChange={(e) => updateItem(index, 'quantity', e.target.value)}
                                                        className="w-20 p-1 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                                                    />
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={item.rate}
                                                        onChange={(e) => updateItem(index, 'rate', e.target.value)}
                                                        className="w-20 p-1 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                                                    />
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        // step="0.01"
                                                        value={item.amount}
                                                        onChange={(e) => updateItem(index, 'amount', e.target.value)}
                                                        className="w-24 p-1 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                                                    />
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                                                    <button
                                                        onClick={() => removeItem(index)}
                                                        className="text-red-600 hover:text-red-900 focus:outline-none"
                                                    >
                                                        Remove
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="text-center py-6 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
                                <p className="text-gray-500">No items added yet</p>
                            </div>
                        )}
                    </div>

                    {/* Payment Section */}
                    <div className="bg-gray-50 p-4 rounded-lg border border-gray-200 mb-6">
                        <h3 className="text-lg font-medium text-gray-800 mb-4">Payment Information</h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Total Amount</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                        <span className="text-gray-500">Rs. </span>
                                    </div>
                                    <input
                                        type="number"
                                        value={newEntry.totalAmount}
                                        readOnly
                                        className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md bg-gray-100"
                                    />
                                </div>
                            </div>
                            {/* <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Amount Paid *</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                        <span className="text-gray-500">Rs. </span>
                                    </div>
                                    <input
                                        type="number"
                                        min="0"
                                        max={newEntry.totalAmount}
                                        value={newEntry.amountPaid || ''}
                                        onChange={handleAmountPaidChange}
                                        className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                                    />
                                </div>
                            </div> */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Balance Due</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                        <span className="text-gray-500">Rs. </span>
                                    </div>
                                    <input
                                        type="number"
                                        value={newEntry.remainingBalance}
                                        readOnly
                                        className={`block w-full pl-10 pr-3 py-2 border rounded-md bg-gray-100 ${newEntry.remainingBalance > 0 ? 'border-yellow-300 bg-yellow-50' : 'border-gray-300'
                                            }`}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Submit Button */}
                    <div className="flex justify-end">
                        <button
                            onClick={submitLedgerEntry}
                            disabled={loading || !selectedSupplier || newEntry.items.length === 0}
                            className={`px-6 py-2 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-offset-2 ${loading || !selectedSupplier || newEntry.items.length === 0
                                ? 'bg-gray-400 cursor-not-allowed'
                                : 'bg-purple-600 hover:bg-purple-700 focus:ring-purple-500'
                                }`}
                        >
                            {loading ? (
                                <span className="flex items-center">
                                    <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    Processing...
                                </span>
                            ) : isEditing ? 'Update Entry' : 'Save Purchase Entry'}
                        </button>
                    </div>
                </div>

                {/* Transactions Section */}
                <div className="bg-white rounded-lg shadow p-3">
                    <div className="flex justify-between items-center">
                        <h2 className="text-xl font-semibold text-gray-800">Recent Transactions</h2>
                        <div className="flex space-x-2">
                            <button
                                onClick={() => setShowAllTransactionsModal(true)}
                                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                            >
                                View All
                            </button>
                            {/* <button
                                onClick={() => window.ipc.invoke('export-ledger-entries')}
                                className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
                            >
                                Export
                            </button> */}
                        </div>
                    </div>

                    {/* <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Supplier</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invoice No</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Paid</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Balance</th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {ledgerEntries.slice(0, 10).map((entry) => (
                                    <tr key={entry._id} className="hover:bg-gray-50">
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                            {new Date(entry.date).toLocaleDateString()}
                                        </td>
                                        <td className="px-6 py-4 text-sm text-gray-900">
                                            {entry.purchaserName}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            {entry.invoiceNo}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            Rs. {entry.debit.toFixed(2)}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            Rs. {entry.credit}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${entry.debit - entry.credit > 0 ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'
                                                }`}>
                                                Rs. {(entry.debit - entry.credit).toFixed(2)}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                                            <button
                                                onClick={() => editLedgerEntry(entry)}
                                                className="text-blue-600 hover:text-blue-900 focus:outline-none"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                onClick={() => viewTransactionDetails(entry)}
                                                className="text-green-600 hover:text-green-900 focus:outline-none"
                                            >
                                                View
                                            </button>
                                            <button
                                                onClick={() => deleteLedgerEntry(entry._id)}
                                                className="text-red-600 hover:text-red-900 focus:outline-none"
                                            >
                                                Delete
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div> */}
                </div>
            </div>

            {/* All Transactions Modal */}
            {showAllTransactionsModal && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-lg shadow-xl w-full max-w-6xl max-h-[90vh] flex flex-col">
                        <div className="p-4 border-b border-gray-200">
                            <div className="flex justify-between items-center">
                                <h3 className="text-lg font-medium text-gray-900">All Transactions</h3>
                                <div className="flex items-center space-x-4">
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                            <svg className="h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                                                <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
                                            </svg>
                                        </div>
                                        <input
                                            type="text"
                                            placeholder="Search transactions..."
                                            value={transactionSearchTerm}
                                            onChange={(e) => setTransactionSearchTerm(e.target.value)}
                                            className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                        />
                                    </div>
                                    <button
                                        onClick={() => setShowAllTransactionsModal(false)}
                                        className="text-gray-400 hover:text-gray-500"
                                    >
                                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                </div>
                            </div>
                        </div>
                        <div className="overflow-y-auto flex-1">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50 sticky top-0">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Supplier</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invoice No</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total Amount</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount Paid</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Balance</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {filteredTransactions.map((entry) => (
                                        <React.Fragment key={entry._id}>
                                            <tr className="hover:bg-gray-50">
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                                    {new Date(entry.date).toLocaleDateString()}
                                                </td>
                                                <td className="px-6 py-4 text-sm text-gray-900">
                                                    {entry.purchaserName}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {entry.invoiceNo}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    Rs. {entry.debit?.toFixed(2)}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    Rs. {entry.credit}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${(entry.debit || 0) - (entry.credit || 0) > 0
                                                        ? 'bg-yellow-100 text-yellow-800'
                                                        : 'bg-green-100 text-green-800'
                                                        }`}>
                                                        Rs. {((entry.debit || 0) - (entry.credit || 0)).toFixed(2)}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                                                    {!entry?.deleted && (
                                                        <>
                                                            <button
                                                                onClick={() => entry && editLedgerEntry(entry)}
                                                                disabled={!entry || !canEditEntry(entry)}
                                                                className={`${entry && canEditEntry(entry)
                                                                    ? 'text-blue-600 hover:text-blue-900'
                                                                    : 'text-gray-400 cursor-not-allowed'
                                                                    } focus:outline-none`}
                                                            >
                                                                Edit
                                                            </button>
                                                            <button
                                                                onClick={() => entry?._id && deleteLedgerEntry(entry._id)}
                                                                disabled={!entry || !canDeleteEntry(entry)}
                                                                className={`${entry && canDeleteEntry(entry)
                                                                    ? 'text-red-600 hover:text-red-900'
                                                                    : 'text-gray-400 cursor-not-allowed'
                                                                    } focus:outline-none`}
                                                            >
                                                                Delete
                                                            </button>
                                                            {entry?.invoiceNo && getPaymentsForInvoice(entry.invoiceNo).length > 0 && (
                                                                <button
                                                                    onClick={() => setShowPayments(prev => ({
                                                                        ...prev,
                                                                        [entry.invoiceNo]: !prev[entry.invoiceNo]
                                                                    }))}
                                                                    className="text-purple-600 hover:text-purple-900 focus:outline-none"
                                                                >
                                                                    {showPayments[entry.invoiceNo] ? 'Hide Payments' : 'Show Payments'}
                                                                </button>
                                                            )}
                                                        </>
                                                    )}
                                                </td>
                                            </tr>

                                            {/* Payment rows */}
                                            
                                            {showPayments[entry.invoiceNo] && getPaymentsForInvoice(entry.invoiceNo).map(payment => (
                                                <tr key={payment._id} className="bg-gray-50">
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 pl-10">
                                                        {new Date(payment.date).toLocaleDateString()}
                                                    </td>
                                                    <td className="px-6 py-4 text-sm text-gray-900">
                                                        {payment.description}
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                        Payment
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                        -
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                        Rs. {payment.credit?.toFixed(2)}
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                        <span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                                            Payment
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                                                        <button
                                                            onClick={() => deletePaymentEntry(payment._id)}
                                                            className="text-red-600 hover:text-red-900 focus:outline-none"
                                                        >
                                                            Delete
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </React.Fragment>
                                    ))}
                                </tbody>
                            </table>
                        
                            { selectedTransaction && getPaymentsForInvoice(selectedTransaction.invoiceNo).length > 0 && (
                                <div className="mt-6">
                                    <h4 className="text-md font-medium text-gray-900 mb-2">Payment History</h4>
                                    <div className="overflow-x-auto">
                                        <table className="min-w-full divide-y divide-gray-200">
                                            <thead className="bg-gray-50">
                                                <tr>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Mode</th>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Description</th>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody className="bg-white divide-y divide-gray-200">
                                                {getPaymentsForInvoice(selectedTransaction.invoiceNo).map(payment => (
                                                    <tr key={payment._id}>
                                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                                            {new Date(payment.date).toLocaleDateString()}
                                                        </td>
                                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                                            Rs. {payment.credit?.toFixed(2)}
                                                        </td>
                                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                                            {payment.paymentMode || '-'}
                                                        </td>
                                                        <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                                            {payment.description || '-'}
                                                        </td>
                                                        <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                                                            <button
                                                                onClick={() => deletePaymentEntry(payment._id)}
                                                                className="text-red-600 hover:text-red-900 focus:outline-none"
                                                            >
                                                                Delete
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </div>
                        <div className="p-4 border-t border-gray-200 bg-gray-50">
                            <div className="flex justify-between items-center">
                                <span className="text-sm text-gray-500">
                                    Showing {filteredTransactions.length} of {ledgerEntries.length} transactions
                                </span>
                                <button
                                    onClick={() => setShowAllTransactionsModal(false)}
                                    className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Transaction Details Modal */}
            {selectedTransaction && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
                        <div className="p-4 border-b border-gray-200">
                            <div className="flex justify-between items-center">
                                <h3 className="text-lg font-medium text-gray-900">Transaction Details</h3>
                                <div className="flex space-x-2">
                                    <button
                                        onClick={() => {
                                            closeTransactionDetails();
                                            editLedgerEntry(selectedTransaction);
                                        }}
                                        className="px-3 py-1 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        onClick={() => deleteLedgerEntry(selectedTransaction._id)}
                                        className="px-3 py-1 bg-red-600 text-white rounded-md hover:bg-red-700"
                                    >
                                        Delete
                                    </button>
                                    <button
                                        onClick={closeTransactionDetails}
                                        className="text-gray-400 hover:text-gray-500"
                                    >
                                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                </div>
                            </div>
                        </div>
                        <div className="overflow-y-auto flex-1 p-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                                <div>
                                    <h4 className="text-md font-medium text-gray-900 mb-2">Supplier Information</h4>
                                    <div className="space-y-2">
                                        <div>
                                            <p className="text-sm font-medium text-gray-500">Supplier Name</p>
                                            <p className="text-sm text-gray-900">{selectedTransaction.purchaserName}</p>
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium text-gray-500">Invoice Number</p>
                                            <p className="text-sm text-gray-900">{selectedTransaction.invoiceNo}</p>
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium text-gray-500">Date</p>
                                            <p className="text-sm text-gray-900">{new Date(selectedTransaction.date).toLocaleDateString()}</p>
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <h4 className="text-md font-medium text-gray-900 mb-2">Payment Information</h4>
                                    <div className="space-y-2">
                                        <div className="flex justify-between">
                                            <p className="text-sm font-medium text-gray-500">Total Amount</p>
                                            <p className="text-sm text-gray-900">Rs. {selectedTransaction.debit.toFixed(2)}</p>
                                        </div>
                                        <div className="flex justify-between">
                                            <p className="text-sm font-medium text-gray-500">Amount Paid</p>
                                            <p className="text-sm text-gray-900">Rs. {selectedTransaction.credit.toFixed(2)}</p>
                                        </div>
                                        <div className="flex justify-between">
                                            <p className="text-sm font-medium text-gray-500">Balance Due</p>
                                            <p className={`text-sm ${selectedTransaction.debit - selectedTransaction.credit > 0 ? 'text-yellow-600' : 'text-green-600'
                                                }`}>
                                                Rs. {(selectedTransaction.debit - selectedTransaction.credit).toFixed(2)}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <h4 className="text-md font-medium text-gray-900 mb-2">Items Purchased</h4>
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead className="bg-gray-50">
                                        <tr>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Item</th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company</th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Size</th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Qty</th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Rate</th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-gray-200">
                                        {selectedTransaction.items.map((item, index) => (
                                            <tr key={index}>
                                                <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                                                    {item.name}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                                    {item.company}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                                    {item.width}x{item.height} {item.gm}gm
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                                    {item.type}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                                    {item.quantity}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                                    Rs. {item.rate}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                                                    Rs. {item.amount}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {selectedTransaction.remarks && (
                                <div className="mt-6">
                                    <h4 className="text-md font-medium text-gray-900 mb-2">Remarks</h4>
                                    <p className="text-sm text-gray-700">{selectedTransaction.remarks}</p>
                                </div>
                            )}
                        </div>
                        <div className="p-4 border-t border-gray-200 bg-gray-50">
                            <div className="flex justify-end">
                                <button
                                    onClick={closeTransactionDetails}
                                    className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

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
                                    placeholder="Search products..."
                                    value={itemSearchTerm}
                                    onChange={(e) => setItemSearchTerm(e.target.value)}
                                    className="block w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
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
                                                    {item.width}x{item.height} {item.gm}gm
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {item.qty}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    Rs. {item.std}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    <button
                                                        onClick={() => {
                                                            addItemToEntry(item);
                                                            setShowItemModal(false);
                                                            setItemSearchTerm('');
                                                        }}
                                                        className="text-blue-600 hover:text-blue-900 font-medium"
                                                    >
                                                        Select
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={6} className="px-6 py-4 text-center text-sm text-gray-500">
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

            {/* Supplier Selection Modal */}
            {showSupplierModal && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
                    <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[80vh] flex flex-col">
                        <div className="p-4 border-b border-gray-200">
                            <div className="flex justify-between items-center">
                                <h3 className="text-lg font-medium text-gray-900">Select Supplier</h3>
                                <button
                                    onClick={() => {
                                        setShowSupplierModal(false);
                                        setSupplierSearchTerm('');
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
                                    placeholder="Search suppliers..."
                                    value={supplierSearchTerm}
                                    onChange={(e) => setSupplierSearchTerm(e.target.value)}
                                    className="block w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                    autoFocus
                                />
                            </div>
                        </div>
                        <div className="overflow-y-auto flex-1">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50 sticky top-0">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Area</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Phone</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {filteredSuppliers.length > 0 ? (
                                        filteredSuppliers.map((supplier) => (
                                            <tr key={supplier._id} className="hover:bg-gray-50">
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                                                    {supplier.name}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {supplier.address}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {supplier.phone}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {supplier.mail}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    <button
                                                        onClick={() => {
                                                            setSelectedSupplier(supplier);
                                                            setShowSupplierModal(false);
                                                            setSupplierSearchTerm('');
                                                        }}
                                                        className="text-blue-600 hover:text-blue-900 font-medium"
                                                    >
                                                        Select
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={4} className="px-6 py-4 text-center text-sm text-gray-500">
                                                {suppliers.length === 0 ? 'Loading suppliers...' : 'No suppliers found'}
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <div className="p-4 border-t border-gray-200 bg-gray-50">
                            <div className="flex justify-between items-center">
                                <span className="text-sm text-gray-500">
                                    {filteredSuppliers.length} suppliers
                                </span>
                                <button
                                    onClick={() => {
                                        setShowSupplierModal(false);
                                        setSupplierSearchTerm('');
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
        </div>
    );
};

export default Purchaser;