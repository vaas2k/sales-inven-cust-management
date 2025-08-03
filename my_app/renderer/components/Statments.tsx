import React, { useState, useEffect } from 'react';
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
  customerId: string;
  customerName: string;
  items: Array<{
    _id: string;
    name: string;
    qty: number;
    price: number;
  }>;
  loanDetails?: {
    remainingAmount: number;
    paymentHistory: Array<{
      date: string;
      amount: number;
      receiptNumber: string;
    }>;
  };
}

interface Payment {
  _id: string;
  receiptNumber: string;
  amount: number;
  date: string;
  paymentMethod: string;
  notes?: string;
  appliedTo?: Array<{
    invoiceNumber: string;
    amount: number;
  }>;
}

const Statements = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const printRef = React.useRef<HTMLDivElement>(null);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    pageStyle: `
      @page { size: A4; margin: 10mm; }
      @media print {
        body { -webkit-print-color-adjust: exact; }
        .no-print { display: none; }
      }
    `
  });

  useEffect(() => {
    const fetchCustomers = async () => {
      try {
        setIsLoading(true);
        const data = await window.ipc.invoke('get-customers-with-loans');
        setCustomers(data);
      } catch (err) {
        setError('Failed to load customers');
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchCustomers();
  }, []);

  useEffect(() => {
    if (!selectedCustomer) return;

    const fetchCustomerData = async () => {
      try {
        setIsLoading(true);
        const [invData, payData] = await Promise.all([
          window.ipc.invoke('get-customer-loan-invoices', { customerId: selectedCustomer._id }),
          window.ipc.invoke('get-customer-payments', { customerId: selectedCustomer._id })
        ]);
        setInvoices(invData);
        setPayments(payData);
      } catch (err) {
        setError('Failed to load customer data');
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchCustomerData();
  }, [selectedCustomer]);

  const getInvoicePayments = (invoiceNumber: string) => {
    return payments.filter(payment => 
      payment.appliedTo?.some(applied => applied.invoiceNumber === invoiceNumber)
    );
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return isNaN(date.getTime()) 
      ? 'Invalid date' 
      : date.toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount).replace('$', 'Rs. ');
  };

  const getPaymentStatusBadge = (status: string) => {
    const statusClasses = {
      paid: 'bg-green-100 text-green-800',
      partial: 'bg-yellow-100 text-yellow-800',
      unpaid: 'bg-red-100 text-red-800'
    };
    
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusClasses[status as keyof typeof statusClasses] || 'bg-gray-100'}`}>
        {status}
      </span>
    );
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Loan Statements</h1>
        <select
          className="w-64 p-2 border rounded"
          onChange={(e) => setSelectedCustomer(customers.find(c => c._id === e.target.value) || null)}
          value={selectedCustomer?._id || ''}
          disabled={isLoading}
        >
          <option value="">Select a customer</option>
          {customers.map(customer => (
            <option key={customer._id} value={customer._id}>
              {customer.name} (Balance: {formatCurrency(customer.balance)})
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-6">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      ) : selectedCustomer ? (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="p-4 border-b">
            <h2 className="text-lg font-semibold">
              Loan Invoices for {selectedCustomer.name}
            </h2>
            <p className="text-sm text-gray-600">
              Current Balance: <span className="font-medium">{formatCurrency(selectedCustomer.balance)}</span>
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invoice #</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total Amount</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount Paid</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Remaining</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {invoices.map((invoice) => {
                  const invoicePayments = getInvoicePayments(invoice.invoiceNumber);
                  const remainingAmount = invoice.total - invoice.amountPaid;
                  
                  return (
                    <React.Fragment key={invoice._id}>
                      <tr className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap font-medium">
                          #{invoice.invoiceNumber}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {formatDate(invoice.date)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {formatCurrency(invoice.total)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {formatCurrency(invoice.amountPaid)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {formatCurrency(remainingAmount)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {getPaymentStatusBadge(invoice.paymentStatus)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <button
                            onClick={() => handlePrint()}
                            className="text-blue-600 hover:text-blue-800 mr-3 no-print"
                          >
                            Print
                          </button>
                        </td>
                      </tr>
                      
                      {/* Payments details row */}
                      {invoicePayments.length > 0 && (
                        <tr>
                          <td colSpan={7} className="px-6 py-4 bg-gray-50">
                            <div className="ml-8">
                              <h4 className="font-medium mb-2">Payment History</h4>
                              <table className="min-w-full divide-y divide-gray-200 border">
                                <thead className="bg-gray-100">
                                  <tr>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Receipt #</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Method</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Notes</th>
                                  </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                  {invoicePayments.map((payment) => (
                                    <tr key={payment._id}>
                                      <td className="px-4 py-2 whitespace-nowrap">#{payment.receiptNumber}</td>
                                      <td className="px-4 py-2 whitespace-nowrap">{formatDate(payment.date)}</td>
                                      <td className="px-4 py-2 whitespace-nowrap capitalize">{payment.paymentMethod}</td>
                                      <td className="px-4 py-2 whitespace-nowrap text-green-600">{formatCurrency(payment.amount)}</td>
                                      <td className="px-4 py-2">{payment.notes || '-'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {invoices.length === 0 && (
            <div className="p-8 text-center text-gray-500">
              No loan invoices found for this customer
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow p-8 text-center">
          <p className="text-gray-500">Please select a customer to view loan statements</p>
        </div>
      )}

      {/* Printable Content */}
      <div ref={printRef} className="hidden">
        {selectedCustomer && (
          <div className="p-6">
            <div className="text-center mb-6">
              <h1 className="text-2xl font-bold">Loan Statements</h1>
              <p className="text-gray-600">Generated on {new Date().toLocaleDateString()}</p>
            </div>

            <div className="mb-6">
              <h2 className="text-xl font-semibold mb-2">Customer Information</h2>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p><strong>Name:</strong> {selectedCustomer.name}</p>
                  <p><strong>Current Balance:</strong> {formatCurrency(selectedCustomer.balance)}</p>
                </div>
              </div>
            </div>

            <h2 className="text-xl font-semibold mb-4">Loan Invoices</h2>
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-gray-100">
                  <th className="p-2 border text-left">Invoice #</th>
                  <th className="p-2 border text-left">Date</th>
                  <th className="p-2 border text-right">Total</th>
                  <th className="p-2 border text-right">Paid</th>
                  <th className="p-2 border text-right">Remaining</th>
                  <th className="p-2 border text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map(invoice => {
                  const invoicePayments = getInvoicePayments(invoice.invoiceNumber);
                  const remainingAmount = invoice.total - invoice.amountPaid;
                  
                  return (
                    <React.Fragment key={invoice._id}>
                      <tr>
                        <td className="p-2 border">#{invoice.invoiceNumber}</td>
                        <td className="p-2 border">{formatDate(invoice.date)}</td>
                        <td className="p-2 border text-right">{formatCurrency(invoice.total)}</td>
                        <td className="p-2 border text-right">{formatCurrency(invoice.amountPaid)}</td>
                        <td className="p-2 border text-right">{formatCurrency(remainingAmount)}</td>
                        <td className="p-2 border capitalize">{invoice.paymentStatus}</td>
                      </tr>
                      
                      {invoicePayments.length > 0 && (
                        <tr>
                          <td colSpan={6} className="p-2 border">
                            <div className="ml-4">
                              <h4 className="font-medium mb-1">Payments:</h4>
                              <table className="w-full border-collapse">
                                <thead>
                                  <tr className="bg-gray-50">
                                    <th className="p-1 border text-left">Receipt #</th>
                                    <th className="p-1 border text-left">Date</th>
                                    <th className="p-1 border text-left">Method</th>
                                    <th className="p-1 border text-right">Amount</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {invoicePayments.map(payment => (
                                    <tr key={payment._id}>
                                      <td className="p-1 border">#{payment.receiptNumber}</td>
                                      <td className="p-1 border">{formatDate(payment.date)}</td>
                                      <td className="p-1 border capitalize">{payment.paymentMethod}</td>
                                      <td className="p-1 border text-right">{formatCurrency(payment.amount)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Statements;