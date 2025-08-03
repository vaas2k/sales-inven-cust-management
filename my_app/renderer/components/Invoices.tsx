import React, { useState } from 'react';
import { useRouter } from 'next/router';

interface Sale {
  id: string;
  date: string;
  customerName: string;
  invoiceNumber: string;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  items: {
    productName: string;
    quantity: number;
    price: number;
    total: number;
  }[];
}

const CustomerStatements = () => {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState({
    startDate: '',
    endDate: ''
  });
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  // Mock data - replace with actual data from your API
  const customers = [
    { id: '1', name: 'John Doe', phone: '1234567890' },
    { id: '2', name: 'Jane Smith', phone: '9876543210' },
    { id: '3', name: 'Robert Johnson', phone: '5551234567' },
  ];

  const sales: Sale[] = [
    {
      id: '1',
      date: '2023-05-15',
      customerName: 'John Doe',
      invoiceNumber: 'INV-001',
      totalAmount: 1250.50,
      paidAmount: 1000.00,
      balance: 250.50,
      items: [
        { productName: 'Product A', quantity: 2, price: 250, total: 500 },
        { productName: 'Product B', quantity: 3, price: 250.50, total: 750.50 }
      ]
    },
    {
      id: '2',
      date: '2023-05-18',
      customerName: 'John Doe',
      invoiceNumber: 'INV-002',
      totalAmount: 850.00,
      paidAmount: 850.00,
      balance: 0,
      items: [
        { productName: 'Product C', quantity: 1, price: 350, total: 350 },
        { productName: 'Product D', quantity: 2, price: 250, total: 500 }
      ]
    },
    {
      id: '3',
      date: '2023-05-20',
      customerName: 'Jane Smith',
      invoiceNumber: 'INV-003',
      totalAmount: 420.75,
      paidAmount: 400.00,
      balance: 20.75,
      items: [
        { productName: 'Product E', quantity: 1, price: 420.75, total: 420.75 }
      ]
    },
  ];

  const filteredSales = sales.filter(sale => {
    // Filter by search term (invoice number or customer name)
    const matchesSearch = searchTerm === '' || 
      sale.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase()) || 
      sale.customerName.toLowerCase().includes(searchTerm.toLowerCase());
    
    // Filter by selected customer
    const matchesCustomer = selectedCustomer === '' || 
      sale.customerName === customers.find(c => c.id === selectedCustomer)?.name;
    
    // Filter by date range
    const matchesDate = dateFilter.startDate === '' || dateFilter.endDate === '' || 
      (sale.date >= dateFilter.startDate && sale.date <= dateFilter.endDate);
    
    return matchesSearch && matchesCustomer && matchesDate;
  });

  const toggleRowExpand = (id: string) => {
    setExpandedRow(expandedRow === id ? null : id);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="p-6 border-b border-gray-200 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Customer Statements
        </h2>
        
        <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
          <div className="relative w-full md:w-64">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <svg className="h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
              </svg>
            </div>
            <input
              type="text"
              placeholder="Search by invoice or customer..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            />
          </div>
          
          <select
            value={selectedCustomer}
            onChange={(e) => setSelectedCustomer(e.target.value)}
            className="block w-full md:w-48 pl-3 pr-10 py-2 text-base border border-gray-300 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm rounded-md"
          >
            <option value="">All Customers</option>
            {customers.map(customer => (
              <option key={customer.id} value={customer.id}>
                {customer.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      
      {/* Date Range Filter */}
      <div className="px-6 py-3 border-b border-gray-200 bg-gray-50 flex flex-col sm:flex-row gap-3">
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-gray-700">From:</label>
          <input
            type="date"
            value={dateFilter.startDate}
            onChange={(e) => setDateFilter({...dateFilter, startDate: e.target.value})}
            className="border border-gray-300 rounded-md px-3 py-1 focus:ring-blue-500 focus:border-blue-500 text-sm"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-gray-700">To:</label>
          <input
            type="date"
            value={dateFilter.endDate}
            onChange={(e) => setDateFilter({...dateFilter, endDate: e.target.value})}
            className="border border-gray-300 rounded-md px-3 py-1 focus:ring-blue-500 focus:border-blue-500 text-sm"
          />
        </div>
        <button
          onClick={() => setDateFilter({ startDate: '', endDate: '' })}
          className="ml-auto text-sm text-blue-600 hover:text-blue-800"
        >
          Clear Dates
        </button>
      </div>
      
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invoice</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Customer</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Paid</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Balance</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredSales.length > 0 ? (
              filteredSales.map((sale) => (
                <React.Fragment key={sale.id}>
                  <tr className="hover:bg-gray-50 cursor-pointer" onClick={() => toggleRowExpand(sale.id)}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{new Date(sale.date).toLocaleDateString()}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{sale.invoiceNumber}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{sale.customerName}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">Rs. {sale.totalAmount.toFixed(2)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">Rs. {sale.paidAmount.toFixed(2)}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${sale.balance === 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                        Rs. {sale.balance.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          // Handle print action
                        }}
                        className="text-blue-600 hover:text-blue-900 mr-3"
                      >
                        Print
                      </button>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          // Handle payment action
                        }}
                        className="text-green-600 hover:text-green-900"
                      >
                        Payment
                      </button>
                    </td>
                  </tr>
                  {expandedRow === sale.id && (
                    <tr>
                      <td colSpan={7} className="px-6 py-4 bg-gray-50">
                        <div className="bg-white p-4 rounded-md shadow-inner border border-gray-200">
                          <h4 className="font-medium text-gray-700 mb-2">Items</h4>
                          <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-100">
                              <tr>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Product</th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Qty</th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Price</th>
                                <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {sale.items.map((item, index) => (
                                <tr key={index}>
                                  <td className="px-4 py-2 text-sm text-gray-500">{item.productName}</td>
                                  <td className="px-4 py-2 text-sm text-gray-500">{item.quantity}</td>
                                  <td className="px-4 py-2 text-sm text-gray-500">Rs. {item.price.toFixed(2)}</td>
                                  <td className="px-4 py-2 text-sm text-gray-500">Rs. {item.total.toFixed(2)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="px-6 py-4 text-center text-sm text-gray-500">
                  No sales records found matching your criteria
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      
      {/* Summary Section */}
      <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex flex-col sm:flex-row justify-between items-center">
        <div className="text-sm text-gray-500 mb-2 sm:mb-0">
          Showing <span className="font-medium">{filteredSales.length}</span> of <span className="font-medium">{sales.length}</span> transactions
        </div>
        <div className="flex gap-4">
          <div className="text-sm">
            <span className="text-gray-500">Total Sales:</span>{' '}
            <span className="font-medium">
              Rs. {filteredSales.reduce((sum, sale) => sum + sale.totalAmount, 0).toFixed(2)}
            </span>
          </div>
          <div className="text-sm">
            <span className="text-gray-500">Total Balance:</span>{' '}
            <span className="font-medium text-red-600">
              Rs. {filteredSales.reduce((sum, sale) => sum + sale.balance, 0).toFixed(2)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerStatements;