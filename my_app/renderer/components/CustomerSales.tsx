import React, { useEffect, useState } from 'react';
import { useReactToPrint } from 'react-to-print';
import ViewPrint from './ViewPrint';
import CustomerView from './CustomerView';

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
  customerPrevBalance?: number;
  customerNewBalance?: number;
}

const CustomerSales = () => {
  const [sales, setSales] = useState<Sale[]>([]);
  const [filteredSales, setFilteredSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<{ _id: string, name: string }[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [dateFilter, setDateFilter] = useState({
    startDate: '',
    endDate: ''
  });
  const [searchQuery, setSearchQuery] = useState('');
  const printRef = React.useRef<HTMLDivElement>(null);
  const [printData, setPrintData] = useState<any>({});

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

  // Fetch customers for filter
  const fetchCustomers = async () => {
    try {
      const data = await window.ipc.invoke('get-customers');
      setCustomers(data);
    } catch (err) {
      console.error('Failed to fetch customers:', err);
    }
  };

  useEffect(() => {
    fetchSales();
    fetchCustomers();
  }, []);

  // Utility to check if two dates fall on the same calendar day (local time)
  const isSameDay = (d1: Date, d2: Date) =>
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate();

  // Apply filters based on selected options
  useEffect(() => {
    let filtered = [...sales];

    // 1. Date Range Filter
    if (dateFilter.startDate && dateFilter.endDate) {
      const start = new Date(dateFilter.startDate);
      const end = new Date(dateFilter.endDate);
      end.setHours(23, 59, 59, 999); // include entire end day

      filtered = filtered.filter(sale => {
        const saleDate = new Date(sale.date);
        return saleDate >= start && saleDate <= end;
      });
    }

    // 2. Customer Filter
    if (selectedCustomer) {
      filtered = filtered.filter(sale => sale.customerId === selectedCustomer._id);
    }

    // 3. Search Query Filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(sale =>
        sale.invoiceNumber.toString().includes(query))
    }

    setFilteredSales(filtered);
  }, [sales, dateFilter, selectedCustomer, searchQuery]);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const printInvoice = async (sale: Sale) => {
    try {
      setPrintData(sale);
      setTimeout(() => {
        handlePrint();
      }, 300);
    } catch (error) {
      console.log(error);
    }
  };

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    onAfterPrint: () => {
      setPrintData({});
      console.log('Printing completed');
    },
  });

  const deleteInvoice = async (_id: string) => {
    try {
      const confirmed = await window.ipc.invoke('confirm-dialog', {
        message: 'Are you sure you want to delete this invoice?'
      });
      if (!confirmed) return;

      await window.ipc.invoke('delete-invoice', _id);
      await window.ipc.invoke('show-notification', {
        title: 'Success',
        body: 'Invoice deleted successfully!'
      });
      fetchSales();
    } catch (err) {
      await window.ipc.invoke('show-notification', {
        title: 'Failure',
        body: 'Failed to delete invoice'
      });
      console.error(err);
    }
  };

  const handleSaleReverse = async (sale: Sale) => {
    const confirm = await window.ipc.invoke('confirm-dialog', {
      message: 'Are you sure you want to reverse this sale?'
    });
    if (!confirm) return;

    try {
      const result = await window.ipc.invoke('reverse-sale', sale);

      if (result.success) {
        await window.ipc.invoke('show-notification', {
          title: 'Success',
          body: 'Sale reversed successfully!'
        });
        await fetchSales();
      } else {
        await window.ipc.invoke('show-notification', {
          title: 'Cannot Reverse Sale',
          body: result.message || 'This sale cannot be reversed',
          type: 'error'
        });
      }
    } catch (err) {
      console.error('Failed to reverse sale:', err);
      await window.ipc.invoke('show-notification', {
        title: 'Error',
        body: err.message || 'Failed to reverse sale',
        type: 'error'
      });
    }
  };

  const clearFilters = () => {
    setDateFilter({ startDate: '', endDate: '' });
    setSelectedCustomer(null);
    setSearchQuery('');
  };

  // Calculate totals for the selected customer
  const calculateTotals = () => {
    if (!selectedCustomer) return { totalSales: 0, totalAmount: 0 };

    const customerSales = filteredSales.filter(sale => sale.customerId === selectedCustomer._id);
    const totalSales = customerSales.length;
    const totalAmount = customerSales.reduce((sum, sale) => sum + sale.total, 0);

    return { totalSales, totalAmount };
  };

  const { totalSales, totalAmount } = calculateTotals();

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200">
      {/* Header Section */}
      <div className="p-6 border-b border-gray-200">
        <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          Customer Sales
        </h2>

        {/* Customer Summary */}
        {selectedCustomer && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-gray-100 p-4 rounded-lg shadow-sm">
              <p className="text-gray-500 text-sm">Customer</p>
              <p className="text-lg font-semibold text-gray-800">{selectedCustomer.name}</p>
            </div>
            <div className="bg-gray-100 p-4 rounded-lg shadow-sm">
              <p className="text-gray-500 text-sm">Total Invoices</p>
              <p className="text-lg font-semibold text-gray-800">{totalSales}</p>
            </div>
            <div className="bg-gray-100 p-4 rounded-lg shadow-sm">
              <p className="text-gray-500 text-sm">Total Amount</p>
              <p className="text-lg font-semibold text-gray-800">Rs. {totalAmount.toLocaleString()}</p>
            </div>
          </div>
        )}

        {/* Filters Section */}
        <div className="mt-4 flex flex-col md:flex-row gap-4">
          <div className="flex-1">
            <button
              onClick={() => setShowCustomerModal(true)}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
              </svg>
              {selectedCustomer ? selectedCustomer.name : "Select Customer"}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700 whitespace-nowrap">From:</label>
            <input
              type="date"
              value={dateFilter.startDate}
              onChange={(e) => setDateFilter({ ...dateFilter, startDate: e.target.value })}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700 whitespace-nowrap">To:</label>
            <input
              type="date"
              value={dateFilter.endDate}
              min={dateFilter.startDate}
              onChange={(e) => setDateFilter({ ...dateFilter, endDate: e.target.value })}
              className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div className="flex-1">
            <div className="relative">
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
            onClick={clearFilters}
            className="px-4 py-2 text-sm text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-md transition-colors"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Sales Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invoice #</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Items</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Balance</th>
              <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-6 py-4 text-center">
                  Loading sales data...
                </td>
              </tr>
            ) : filteredSales.length > 0 ? (
              filteredSales.map((sale) => (
                <tr key={sale._id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    #{sale.invoiceNumber}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {formatDate(sale.date)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full capitalize ${
                      sale.saleType === 'cash' 
                        ? 'bg-green-100 text-green-800' 
                        : 'bg-blue-100 text-blue-800'
                    }`}>
                      {sale.saleType}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {sale.items.length} items
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    Rs. {sale.total.toLocaleString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {sale.customerNewBalance ? `Rs. ${sale.customerNewBalance.toLocaleString()}` : '-'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                    <button
                      onClick={() => printInvoice(sale)}
                      className="text-blue-600 hover:text-blue-900 px-2 py-1 rounded hover:bg-blue-50 transition-colors"
                    >
                      Print
                    </button>
                    <button
                      onClick={() => setPrintData(sale)}
                      className="text-gray-600 hover:text-gray-900 px-2 py-1 rounded hover:bg-gray-50 transition-colors"
                    >
                      View
                    </button>
                    <button
                      onClick={() => handleSaleReverse(sale)}
                      className="text-gray-600 hover:text-gray-900 px-2 py-1 rounded hover:bg-gray-50 transition-colors"
                    >
                      Reverse
                    </button>
                    <button
                      onClick={() => deleteInvoice(sale._id)}
                      className="text-red-600 hover:text-red-900 px-2 py-1 rounded hover:bg-gray-50 transition-colors"
                    >
                      Delete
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
                      {selectedCustomer ? 'No sales found for this customer.' : 'Please select a customer to view sales.'}
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Customer Selection Modal */}
      {showCustomerModal && (
        <CustomerView
          onSelect={(customer) => {
            if (customer) {
              setSelectedCustomer(customer);
            }
            setShowCustomerModal(false);
          }}
        />
      )}

      {/* Print Preview (hidden) */}
      <div style={{ display: 'none' }}>
        <div ref={printRef}>
          <ViewPrint
            invoiceNumber={printData.invoiceNumber}
            customerName={printData.customerName}
            customerId={printData.customerId}
            saleType={printData.saleType}
            items={printData.items}
            loadingCost={printData.loadingCost}
            total={printData.total}
            customerPrevBalance={printData.customerPrevBalance}
            customerNewBalance={printData.customerNewBalance}
            date={printData.date}
          />
        </div>
      </div>
    </div>
  );
};

export default CustomerSales;