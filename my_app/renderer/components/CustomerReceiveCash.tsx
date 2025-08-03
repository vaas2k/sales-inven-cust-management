'use client';
import React, { useState, useEffect } from 'react';
import ViewRecievePrint from './ViewRecievePrint';
import { useReactToPrint } from 'react-to-print';

interface Customer {
  _id: string;
  name: string;
  balance: number;
}

interface Invoice {
  _id: string;
  invoiceNumber: string;
  total: number;
  amountPaid: number;
  paymentStatus: string;
  date: string;
  saleType: string;
  loanDetails?: {
    remainingAmount: number;
  };
}

interface PaymentData {
  customerId: string;
  customerName: string;
  amount: string;
  date: string;
  paymentMethod: 'cash' | 'cheque' | 'online';
  notes?: string;
  invoiceNumber?: string;
  applyToInvoice?: boolean;
}

const getLocalDateTimeString = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
};

const CustomerReceiveCash = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerInvoices, setCustomerInvoices] = useState<Invoice[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [paymentData, setPaymentData] = useState<PaymentData>({
    customerId: '',
    customerName: '',
    amount: '',
    date: getLocalDateTimeString(),
    paymentMethod: 'cash',
    notes: '',
    invoiceNumber: '',
    applyToInvoice: false
  });
  const [isLoading, setIsLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [showReceipt, setShowReceipt] = useState(false);
  const [receiptData, setReceiptData] = useState({
    receiptNumber: '',
    customerName: '',
    amount: 0,
    date: '',
    paymentMethod: 'cash',
    previousBalance: 0,
    newBalance: 0,
    invoiceNumber: ''
  });
  const printRef = React.useRef<HTMLDivElement>(null);

  const currentBalance = selectedCustomer?.balance || 0;
  const paymentAmount = parseFloat(paymentData.amount) || 0;
  const remainingBalance = currentBalance - paymentAmount;

  useEffect(() => {
    const fetchCustomersWithLoans = async () => {
      try {
        setIsLoading(true);
        const data = await window.ipc.invoke('get-customers-with-loans');
        setCustomers(data);
      } catch (err) {
        console.error('Failed to fetch customers:', err);
        setErrorMessage('Failed to load customers');
      } finally {
        setIsLoading(false);
      }
    };

    fetchCustomersWithLoans();
  }, []);

  const fetchCustomerInvoices = async (customerId: string) => {
    try {
      setIsLoading(true);
      const invoices = await window.ipc.invoke('get-customer-loan-invoices', { customerId });
      setCustomerInvoices(invoices);
    } catch (err) {
      console.error('Failed to fetch invoices:', err);
      setErrorMessage('Failed to load customer invoices');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCustomerSelect = async (customer: Customer) => {
    setSelectedCustomer(customer);
    setPaymentData(prev => ({
      ...prev,
      customerId: customer._id,
      customerName: customer.name,
      amount: '',
      invoiceNumber: '',
      applyToInvoice: false
    }));
    setSelectedInvoice(null);
    await fetchCustomerInvoices(customer._id);
  };

  const handleInvoiceSelect = (invoice: Invoice) => {
    setSelectedInvoice(invoice);
    setPaymentData(prev => ({
      ...prev,
      invoiceNumber: invoice.invoiceNumber,
      applyToInvoice: true
    }));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const checked = type === 'checkbox' ? (e.target as HTMLInputElement).checked : undefined;
    
    setPaymentData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedCustomer) {
      setErrorMessage('Please select a customer');
      return;
    }

    if (paymentAmount <= 0) {
      setErrorMessage('Amount must be greater than 0');
      return;
    }

    if (paymentAmount > currentBalance) {
      setErrorMessage('Amount cannot exceed customer balance');
      return;
    }

    if (paymentData.applyToInvoice && !paymentData.invoiceNumber) {
      setErrorMessage('Please select an invoice to apply payment to');
      return;
    }

    const confirm = await window.ipc.invoke('confirm-dialog', {
      message: 'Are you sure you want to record this payment?'
    });
    if (!confirm) return;

    try {
      setIsLoading(true);
      setErrorMessage('');

      const [datePart, timePart] = paymentData.date.split('T');
      const timeWithSeconds = timePart.includes(':') ? 
        (timePart.includes(':') ? timePart : `${timePart}:00`) : 
        `${timePart}:00:00`;
      const fullDateTime = `${datePart}T${timeWithSeconds}`;
      let paymentDate = new Date(fullDateTime);

      if (isNaN(paymentDate.getTime())) {
        paymentDate = new Date();
      }

      const result = await window.ipc.invoke('record-customer-payment', {
        ...paymentData,
        receiptNumber: 'RC-' + Math.floor(Math.random() * 10000),
        amount: paymentAmount,
        previousBalance: currentBalance,
        newBalance: remainingBalance,
        type: 'credit',
        invoiceNumber: paymentData.applyToInvoice ? paymentData.invoiceNumber : undefined,
        date: paymentDate.toISOString(),
        createdAt: new Date()
      });

      if (result.success) {
        setReceiptData({
          receiptNumber: result.receiptNumber,
          customerName: paymentData.customerName,
          amount: paymentAmount,
          date: paymentData.date,
          paymentMethod: paymentData.paymentMethod,
          previousBalance: currentBalance,
          newBalance: remainingBalance,
          invoiceNumber: paymentData.invoiceNumber
        });
        setShowReceipt(true);
        setSuccessMessage(`Payment of Rs. ${paymentAmount.toFixed(2)} recorded successfully!`);
        setPaymentData({
          customerId: '',
          customerName: '',
          amount: '',
          date: getLocalDateTimeString(),
          paymentMethod: 'cash',
          notes: '',
          invoiceNumber: '',
          applyToInvoice: false
        });
        setSelectedCustomer(null);
        setSelectedInvoice(null);
        setTimeout(() => {
          handlePrint();
        }, 300);
        const updatedCustomers = await window.ipc.invoke('get-customers-with-loans');
        setCustomers(updatedCustomers);
      } else {
        setErrorMessage(result.message || 'Failed to record payment');
      }
    } catch (err) {
      console.error('Payment error:', err);
      setErrorMessage('An error occurred while recording payment');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    onAfterPrint: () => {
      setShowReceipt(false);
      console.log('Printing completed');
    },
  });

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden max-w-5xl mx-auto">
      <div className="p-6 border-b border-gray-200">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Receive Cash Payment
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="p-6">
        {successMessage && (
          <div className="mb-4 p-3 bg-green-100 text-green-700 rounded-md">
            {successMessage}
          </div>
        )}
        {errorMessage && (
          <div className="mb-4 p-3 bg-red-100 text-red-700 rounded-md">
            {errorMessage}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6">
          {/* Customer Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Customer *</label>
            {isLoading && !selectedCustomer ? (
              <div className="animate-pulse bg-gray-200 h-10 rounded-md"></div>
            ) : (
              <div className="space-y-2">
                <select
                  value={selectedCustomer?._id || ''}
                  onChange={(e) => {
                    const customer = customers.find(c => c._id === e.target.value);
                    if (customer) handleCustomerSelect(customer);
                  }}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                >
                  <option value="">Select a customer</option>
                  {customers.map(customer => (
                    <option key={customer._id} value={customer._id}>
                      {customer.name} (Balance: Rs. {customer.balance.toFixed(2)})
                    </option>
                  ))}
                </select>
                {selectedCustomer && (
                  <div className="p-3 bg-blue-50 rounded-md space-y-1">
                    <p className="text-sm font-medium text-gray-700">Selected: {selectedCustomer.name}</p>
                    <div className="grid grid-cols-3 gap-2 text-sm">
                      <div className="bg-white p-2 rounded">
                        <p className="text-xs text-gray-500">Current Balance</p>
                        <p className="font-semibold">Rs. {currentBalance.toFixed(2)}</p>
                      </div>
                      <div className="bg-white p-2 rounded">
                        <p className="text-xs text-gray-500">Payment Amount</p>
                        <p className={`font-semibold ${paymentAmount > 0 ? 'text-blue-600' : 'text-gray-600'}`}>
                          Rs. {paymentAmount > 0 ? paymentAmount.toFixed(2) : '0.00'}
                        </p>
                      </div>
                      <div className="bg-white p-2 rounded">
                        <p className="text-xs text-gray-500">Remaining Balance</p>
                        <p className={`font-semibold ${remainingBalance > 0 ? 'text-amber-600' :
                          remainingBalance < 0 ? 'text-red-600' : 'text-green-600'
                          }`}>
                          Rs. {remainingBalance.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Customer Loan Invoices */}
          {/* {selectedCustomer && customerInvoices.length > 0 && (
            <div className="border border-gray-200 rounded-md p-4">
              <h3 className="text-lg font-medium text-gray-800 mb-3">Outstanding Loan Invoices</h3>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invoice #</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Paid</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Remaining</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {customerInvoices.map(invoice => (
                      <tr 
                        key={invoice._id} 
                        className={`${selectedInvoice?._id === invoice._id ? 'bg-blue-50' : ''} hover:bg-gray-50 cursor-pointer`}
                        onClick={() => handleInvoiceSelect(invoice)}
                      >
                        <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">{invoice.invoiceNumber}</td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                          {new Date(invoice.date).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                          Rs. {invoice.total.toFixed(2)}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                          Rs. {invoice.amountPaid.toFixed(2)}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                          Rs. {(invoice.total - invoice.amountPaid).toFixed(2)}
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full 
                            ${invoice.paymentStatus === 'paid' ? 'bg-green-100 text-green-800' :
                              invoice.paymentStatus === 'partial' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-red-100 text-red-800'}`}>
                            {invoice.paymentStatus}
                          </span>
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInvoiceSelect(invoice);
                              setPaymentData(prev => ({
                                ...prev,
                                amount: (invoice.total - invoice.amountPaid).toString(),
                                applyToInvoice: true
                              }));
                            }}
                            className="text-blue-600 hover:text-blue-900"
                          >
                            Pay Full
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )} */}

          {/* Payment Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Amount (Rs.) *</label>
              <input
                type="number"
                name="amount"
                value={paymentData.amount}
                onChange={handleInputChange}
                min="0"
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Date & Time *</label>
              <input
                type="datetime-local"
                name="date"
                value={paymentData.date}
                onChange={handleInputChange}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Payment Method *</label>
              <select
                name="paymentMethod"
                value={paymentData.paymentMethod}
                onChange={handleInputChange}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                required
              >
                <option value="cash">Cash</option>
                <option value="online">Online</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
          </div>

          {paymentData.applyToInvoice && customerInvoices.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Select Invoice</label>
              <select
                name="invoiceNumber"
                value={paymentData.invoiceNumber}
                onChange={handleInputChange}
                className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                required
              >
                <option value="">Select an invoice</option>
                {customerInvoices.map(invoice => (
                  <option key={invoice._id} value={invoice.invoiceNumber}>
                    #{invoice.invoiceNumber} - Rs. {invoice.total.toFixed(2)} (Remaining: Rs. {(invoice.total - invoice.amountPaid).toFixed(2)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              name="notes"
              value={paymentData.notes}
              onChange={handleInputChange}
              rows={3}
              className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="submit"
            disabled={isLoading || !selectedCustomer || paymentAmount <= 0}
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-md flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Processing...
              </>
            ) : (
              <>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                </svg>
                Record Payment
              </>
            )}
          </button>
        </div>
      </form>
      {showReceipt && (
        <ViewRecievePrint
          receiptNumber={receiptData.receiptNumber}
          customerName={receiptData.customerName}
          amount={receiptData.amount}
          date={receiptData.date}
          paymentMethod={receiptData.paymentMethod}
          previousBalance={receiptData.previousBalance}
          newBalance={receiptData.newBalance}
          close={() => setShowReceipt(false)}
        />
      )}
      <div style={{ display: 'none' }}>
        <div ref={printRef}>
          <ViewRecievePrint
            receiptNumber={receiptData.receiptNumber}
            customerName={receiptData.customerName}
            amount={receiptData.amount}
            date={receiptData.date}
            paymentMethod={receiptData.paymentMethod}
            previousBalance={receiptData.previousBalance}
            newBalance={receiptData.newBalance}
            close={() => setShowReceipt(false)}
          />
        </div>
      </div>
    </div>
  );
};

export default CustomerReceiveCash;