import React, { useState, useEffect, useRef } from 'react';
import { useReactToPrint } from 'react-to-print';

interface StatementItem {
    name: string;
    amount: number;
}

interface Statement {
    _id: string;
    date: string;
    description: string;
    invoiceNo: string;
    debit: number;
    credit: number;
    balance: number;
    items?: StatementItem[];
    loadingCost?: number;
    paymentStatus?: 'paid' | 'partial' | 'unpaid';
    amountPaid?: number;
    total?: number;
    type?: 'purchase' | 'payment';
}

interface SupplierStatementsProps {
    supplierId: string;
    supplierName: string;
    onClose: () => void;
}

const SupplierStatements: React.FC<SupplierStatementsProps> = ({
    supplierId,
    supplierName,
    onClose
}) => {
    const [statements, setStatements] = useState<Statement[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedStatement, setSelectedStatement] = useState<Statement | null>(null);
    const [paymentAmount, setPaymentAmount] = useState('');
    const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
    const [paymentMode, setPaymentMode] = useState('cash');
    const [filterType, setFilterType] = useState<'all' | 'purchase' | 'payment'>('all');
    const printRef = useRef<HTMLDivElement>(null);

    const fetchStatements = async () => {
        try {
            const data = await window.ipc.invoke('get-supplier-statements', supplierId);

            // Group by invoice number
            const invoiceGroups: Record<string, Statement[]> = {};
            data.forEach(statement => {
                const invoiceNo = statement.invoiceNo || 'misc';
                if (!invoiceGroups[invoiceNo]) {
                    invoiceGroups[invoiceNo] = [];
                }
                invoiceGroups[invoiceNo].push(statement);
            });

            // Sort each group by type (purchase first) and then by date
            Object.values(invoiceGroups).forEach(group => {
                group.sort((a, b) => {
                    // Purchases come before payments
                    if (a.type === 'purchase' && b.type !== 'purchase') return -1;
                    if (a.type !== 'purchase' && b.type === 'purchase') return 1;

                    // Then sort by date
                    return new Date(a.date).getTime() - new Date(b.date).getTime();
                });
            });

            // Flatten groups while maintaining invoice sequence and calculate running balance
            const sortedStatements: Statement[] = [];
            let runningBalance = 0;

            // Sort invoices by date (of first entry)
            const sortedInvoices = Object.entries(invoiceGroups).sort(([_, aEntries], [__, bEntries]) => {
                return new Date(aEntries[0].date).getTime() - new Date(bEntries[0].date).getTime();
            });

            sortedInvoices.forEach(([_, entries]) => {
                entries.forEach(entry => {
                    runningBalance += (entry.debit || 0) - (entry.credit || 0);
                    sortedStatements.push({
                        ...entry,
                        balance: runningBalance
                    });
                });
            });

            setStatements(sortedStatements);
        } catch (error) {
            console.error('Error fetching statements:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchStatements();
    }, [supplierId]);

    const handlePrint = useReactToPrint({
        contentRef: printRef,
        onAfterPrint: () => console.log('Printing completed'),
    });

    const handleStatementSelect = (statement: Statement) => {
        setSelectedStatement(statement);
        const remaining = statement.debit - (statement.amountPaid || 0);
        setPaymentAmount(remaining > 0 ? remaining.toString() : '0');
    };

    const handlePaymentSubmit = async () => {
        if (!selectedStatement || !paymentAmount) {
            await window.ipc.invoke('show-notification', {
                title: 'Failure',
                message: 'Please select a statement and enter a payment amount.',
            });
            return;
        }

        const amount = parseFloat(paymentAmount);
        if (isNaN(amount) || amount <= 0) {
            await window.ipc.invoke('show-notification', {
                title: 'Failure',
                message: 'Please enter a valid payment amount.',
            });
            return;
        }

        const remainingAmount = selectedStatement.debit - (selectedStatement.amountPaid || 0);
        if (amount > remainingAmount) {
            await window.ipc.invoke('show-notification', {
                title: 'Failure',
                message: `Payment amount cannot exceed remaining balance of Rs. ${remainingAmount.toLocaleString()}.`,
            });
            return;
        }

        try {
            // Record the payment (as a credit)
            const paymentEntry = {
                supplierId,
                date: paymentDate,
                description: `Payment for invoice ${selectedStatement.invoiceNo}`,
                credit: amount,
                debit: 0,
                invoiceNo: selectedStatement.invoiceNo,
                paymentMode,
                type: 'payment'
            };

            await window.ipc.invoke('record-supplier-payment', paymentEntry);

            // Refresh statements
            await fetchStatements();

            // Reset form
            setSelectedStatement(null);
            setPaymentAmount('');
            await window.ipc.invoke('show-notification', {
                title: 'Success',
                message: 'Payment recorded successfully.',
            });
        } catch (error) {
            console.error('Error recording payment:', error);
            await window.ipc.invoke('show-notification', {
                title: 'Failure',
                message: 'Error recording payment.',
            });
        }
    };

    console.log(statements);
    const filteredStatements = statements.filter(statement => {
        if (filterType === 'all') return true;
        return statement.type === filterType;
    });

    const totalDebit = statements.reduce((sum, s) => sum + (s.debit || 0), 0);
    const totalCredit = statements.reduce((sum, s) => sum + (s.credit || 0), 0);
    const currentBalance = statements.length > 0 ? statements[statements.length - 1].balance : 0;

    if (loading) return <div className="p-4">Loading statements...</div>;

    return (
        <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-auto">
            <div className="p-6 border-b border-gray-200 flex justify-between items-center">
                <h3 className="text-lg font-medium text-gray-900">
                    Statements for {supplierName}
                </h3>
                <button onClick={onClose} className="text-gray-400 hover:text-gray-500">
                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>
            </div>

            <div className="p-6">
                {statements.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                        No statements found for this supplier
                    </div>
                ) : (
                    <div className="space-y-6">
                        {/* Summary */}
                        <div className="flex justify-between items-center p-4 bg-gray-50 rounded-md">
                            <div>
                                <h4 className="font-medium text-gray-700">Current Balance</h4>
                                <p className={`text-2xl font-bold ${currentBalance >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
                                    Rs. {Math.abs(currentBalance).toLocaleString()}
                                    {currentBalance >= 0 ? ' (You owe)' : ' (You are owed)'}
                                </p>
                            </div>
                            <div className="text-right">
                                <p className="text-sm text-gray-600">Total Purchases: Rs. {totalDebit.toLocaleString()}</p>
                                <p className="text-sm text-gray-600">Total Payments: Rs. {totalCredit.toLocaleString()}</p>
                            </div>
                        </div>

                        {/* Filter controls */}
                        <div className="flex items-center space-x-4">
                            <label className="text-sm font-medium text-gray-700">Filter:</label>
                            <select
                                value={filterType}
                                onChange={(e) => setFilterType(e.target.value as any)}
                                className="border p-2 rounded"
                            >
                                <option value="all">All Transactions</option>
                                <option value="purchase">Purchases</option>
                                <option value="payment">Payments</option>
                            </select>
                        </div>

                        {/* Outstanding purchases */}
                        <div className="border border-gray-200 rounded-md p-4">
                            <h3 className="text-lg font-medium text-gray-800 mb-3">Outstanding Purchases</h3>
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead className="bg-gray-50">
                                        <tr>
                                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Invoice #</th>
                                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Items</th>
                                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Total</th>
                                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Paid</th>
                                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Remaining</th>
                                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                                            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-gray-200">
                                        {statements
                                            .filter(s => s.type === 'purchase' && (s.debit - (s.amountPaid || 0)) > 0)
                                            .map((statement, index) => {
                                                const remaining = statement.debit - (statement.amountPaid || 0);
                                                return (
                                                    <tr
                                                        key={index}
                                                        className={`${selectedStatement?._id === statement._id ? 'bg-blue-50' : ''} hover:bg-gray-50 cursor-pointer`}
                                                        onClick={() => handleStatementSelect(statement)}
                                                    >
                                                        <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                                            {statement.invoiceNo || '-'}
                                                        </td>
                                                        <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                                                            {new Date(statement.date).toLocaleDateString()}
                                                        </td>
                                                        <td className="px-4 py-2 text-sm text-gray-900 max-w-[200px]">
                                                            <div className='flex flex-col text-[11px]'>
                                                                {statement.items?.map((item, i) => (
                                                                    //@ts-ignore
                                                                    <p key={i}> {item.quantity} x {item.name}</p>
                                                                ))}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                                                            Rs. {statement.debit?.toLocaleString()}
                                                        </td>
                                                        <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                                                            Rs. {(statement.amountPaid || 0).toLocaleString()}
                                                        </td>
                                                        <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                                                            Rs. {remaining.toLocaleString()}
                                                        </td>
                                                        <td className="px-4 py-2 whitespace-nowrap text-sm">
                                                            <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full 
                                                                ${remaining <= 0 ? 'bg-green-100 text-green-800' :
                                                                    (statement.amountPaid || 0) > 0 ? 'bg-yellow-100 text-yellow-800' :
                                                                        'bg-red-100 text-red-800'}`}>
                                                                {remaining <= 0 ? 'paid' :
                                                                    (statement.amountPaid || 0) > 0 ? 'partial' : 'unpaid'}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                                                            {remaining > 0 && (
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleStatementSelect(statement);
                                                                    }}
                                                                    className="text-blue-600 hover:text-blue-900"
                                                                >
                                                                    Make Payment
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Payment Form */}
                        {selectedStatement && (
                            <div className="border border-gray-200 rounded-md p-4 mt-4">
                                <h3 className="text-lg font-medium text-gray-800 mb-3">
                                    Payment for Invoice #{selectedStatement.invoiceNo}
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">
                                            Payment Amount (Max: Rs. {(selectedStatement.debit - (selectedStatement.amountPaid || 0)).toLocaleString()})
                                        </label>
                                        <input
                                            type="number"
                                            value={paymentAmount}
                                            onChange={(e) => setPaymentAmount(e.target.value)}
                                            max={selectedStatement.debit - (selectedStatement.amountPaid || 0)}
                                            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                                            placeholder="Enter amount"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">
                                            Payment Date
                                        </label>
                                        <input
                                            type="date"
                                            value={paymentDate}
                                            onChange={(e) => setPaymentDate(e.target.value)}
                                            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">
                                            Payment Mode
                                        </label>
                                        <select
                                            value={paymentMode}
                                            onChange={(e) => setPaymentMode(e.target.value)}
                                            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                                        >
                                            <option value="cash">Cash</option>
                                            <option value="bank">Bank Transfer</option>
                                            <option value="cheque">Cheque</option>
                                            <option value="other">Other</option>
                                        </select>
                                    </div>
                                    <div className="flex items-end">
                                        <button
                                            onClick={handlePaymentSubmit}
                                            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                                        >
                                            Record Payment
                                        </button>
                                        <button
                                            onClick={() => setSelectedStatement(null)}
                                            className="ml-2 px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* All Transactions Table */}
                        <div className="border border-gray-200 rounded-md p-4">
                            <h3 className="text-lg font-medium text-gray-800 mb-3">All Transactions</h3>
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead className="bg-gray-50">
                                        <tr>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Items</th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Invoice #</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Debit</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Credit</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Balance</th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-gray-200">
                                        {filteredStatements.map((statement, index) => (
                                            <tr key={index} className="hover:bg-gray-50">
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {new Date(statement.date).toLocaleDateString()}
                                                </td>
                                                <td className="px-6 py-4 text-sm text-gray-900 max-w-[200px]">
                                                    {statement.description || (statement.type === 'payment' ? 'Payment' : 'Purchase')}
                                                </td>
                                                <td className="px-4 py-2 text-sm text-gray-900 max-w-[200px]">
                                                    <div className='flex flex-col text-[11px]'>
                                                        {statement.items?.map((item, i) => (
                                                            //@ts-ignore
                                                            <p key={i}> {item.quantity} x {item.name}</p>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                                    {statement.invoiceNo || '-'}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-green-600">
                                                    {statement.debit > 0 ? `Rs. ${statement.debit.toLocaleString()}` : '-'}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-red-600">
                                                    {statement.credit > 0 ? `Rs. ${statement.credit.toLocaleString()}` : '-'}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-medium">
                                                    <span className={statement.balance >= 0 ? 'text-blue-600' : 'text-red-600'}>
                                                        Rs. {Math.abs(statement.balance).toLocaleString()}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot>
                                        <tr className="bg-gray-50 font-medium">

                                            <td colSpan={4} className="px-6 py-2 text-right">Totals:</td>
                                            <td className="px-6 py-2 text-right text-green-600">Rs. {totalDebit.toLocaleString()}</td>
                                            <td className="px-6 py-2 text-right text-red-600">Rs. {totalCredit.toLocaleString()}</td>
                                            <td className="px-6 py-2 text-right text-blue-600">Rs. {currentBalance.toLocaleString()}</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>

                        <div className="mt-4 flex justify-end">
                            <button
                                onClick={handlePrint}
                                className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600"
                            >
                                Print Statement
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Hidden printable content */}
            <div style={{ display: 'none' }}>
                <div ref={printRef} >
                    <style>
                        {`
          @page {
            size: A4 portrait; /* Half A4 size */
            margin: 0.5cm;
          }
          @media print {
            body, html {
              margin: 0;
              padding: 0;
            }
            .page {
              page-break-after: always;
              height: 148mm;
              width: 210mm;
              overflow: hidden;
            }
            .page:last-child {
              page-break-after: auto;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              table-layout: fixed;
            }
            th, td {
              border: 1px solid #ddd;
              padding: 4px;
              text-align: left;
              word-wrap: break-word;
            }
            th {
              background-color: #f2f2f2;
            }
            .description-cell {
              max-width: 120px;
            }
          }
        `}
                    </style>
                    <div className="p-4">
                        <h2 className="text-xl font-bold text-center mb-4">Supplier Statement</h2>
                        <div className="flex justify-between mb-4 text-[12px]">
                            <div>
                                <p><strong>Supplier:</strong> {supplierName}</p>
                                <p><strong>Date:</strong> {new Date().toLocaleDateString()}</p>
                            </div>
                            <div>
                                <p><strong>Current Balance:</strong> Rs. {currentBalance.toLocaleString()}</p>
                            </div>
                        </div>

                        <table className="w-full border-collapse">
                            <thead>
                                <tr className="bg-gray-100 text-[12px]">
                                    <th className="border p-2 text-left">Date</th>
                                    <th className="border p-2 text-left">Description</th>
                                    <th className="border p-2 px 4 text-left">Items</th>
                                    <th className="border p-2 text-left">Invoice #</th>
                                    <th className="border p-2 text-right">Debit</th>
                                    <th className="border p-2 text-right">Credit</th>
                                    <th className="border p-2 text-right">Balance</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredStatements.map((statement, index) => (
                                    <tr key={index}>
                                        <td className="border p-1 text-[11px]">{new Date(statement.date).toLocaleDateString()}</td>
                                        <td className="border p-1 text-[11px]">
                                            {statement.description || (statement.type === 'payment' ? 'Payment' : 'Purchase')}
                                        </td>
                                        <td className="border px-3 p-1 text-[10px]">
                                            <div className='flex flex-col text-[9px]'>
                                                {statement.items?.map((item, i) => (
                                                    //@ts-ignore
                                                    <p key={i}> {item.quantity} x {item.name}</p>
                                                ))}
                                            </div>
                                        </td>
                                        <td className="border p-1 text-[11px]">{statement.invoiceNo || '-'}</td>
                                        <td className="border p-1 text-[11px] text-right">
                                            {statement.debit > 0 ? `Rs. ${statement.debit.toLocaleString()}` : '-'}
                                        </td>
                                        <td className="border p-1 text-[11px] text-right">
                                            {statement.credit > 0 ? `Rs. ${statement.credit.toLocaleString()}` : '-'}
                                        </td>
                                        <td className="border p-1 text-[11px] text-right">
                                            Rs. {Math.abs(statement.balance).toLocaleString()}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="bg-gray-100 font-medium">
                                    <td colSpan={4} className="border p-1 text-[11px] text-right">Totals:</td>
                                    <td className="border p-1 text-[11px] text-right">Rs. {totalDebit.toLocaleString()}</td>
                                    <td className="border p-1 text-[11px] text-right">Rs. {totalCredit.toLocaleString()}</td>
                                    <td className="border p-1 text-[11px] text-right">Rs. {currentBalance.toLocaleString()}</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SupplierStatements;