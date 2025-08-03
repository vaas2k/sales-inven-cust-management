'use client';
import React, { useState } from 'react';
import { useReactToPrint } from 'react-to-print';
import ViewRecievePrint from './ViewRecievePrint';

interface Customer {
  _id?: string;
  name?: string;
  nic?: string;
  phone?: string;
  email?: string;
  balance?: number;
  area?: string;
}
interface Invoice {
  invoiceNumber: number;
  customerId: string;
  customerName: string;
  saleType: string;
  items: {
    name: string;
    width: number;
    height: number;
    gm: number;
    company: string;
    type: string;
    qty: number;
    std: number;
    _id: string;
    rate: number;
    amount: number;
    id: number;
  }[];
  loadingPcs: number;
  loadingRate: number;
  loadingCost: number;
  total: number;
  date: string;
}

interface CustomerDirectoryProps {
  customers: Customer[];
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  fetchCustomers: () => Promise<void>;
}

const CustomerDirectory = ({
  customers,
  searchTerm,
  setSearchTerm,
  fetchCustomers
}: CustomerDirectoryProps) => {
  const [statements, setStatements] = useState<any>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoadingStatements, setIsLoadingStatements] = useState(false);
  const [printData, setPrintData] = useState<any>({});
  const [dateFilter, setDateFilter] = useState({
    startDate: '',
    endDate: ''
  });
  const printRef = React.useRef<HTMLDivElement>(null);

  const filteredCustomers = customers.filter(customer => {
    const term = searchTerm.toLowerCase();
    return (
      customer.name?.toLowerCase().includes(term) ||
      customer.nic?.toLowerCase().includes(term) ||
      customer.phone?.toLowerCase().includes(term)
    );
  });

  const handleDelete = async (id: string) => {
    const confirmed = await window.ipc.invoke('confirm-dialog', {
      message: 'Are you sure you want to save this invoice?'
    });
    if (!confirmed) return;

    try {
      await window.ipc.invoke('delete-customer', id);
      await window.ipc.invoke('show-notification', {
        title: 'Success',
        body: 'Customer Deleted successfully!'
      })
      fetchCustomers();
    } catch (err) {
      alert('Failed to delete customer');
      console.error(err);
    }
  };

  const handleViewStatements = async (customer: Customer) => {
    setIsLoadingStatements(true);
    setSelectedCustomer(customer);
    try {

      console.log(customer);
      const statements = await window.ipc.invoke('customers-statements', {
        id: customer._id,
        name: customer.name
      });
      console.log(statements);
      setStatements(statements);
      setIsModalOpen(true);
    } catch (err) {
      console.error(err);
      await window.ipc.invoke('show-notification', {
        title: 'Failured',
        body: 'Failed to fetch statements'
      })
    } finally {
      setIsLoadingStatements(false);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setStatements([]);
    setSelectedCustomer(null);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
  };

  const sliceNumber = (balance: number) => {
    console.log(balance);
    return parseInt(balance.toString());
  };

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    onAfterPrint: () => {
      setPrintData({});
      console.log('Printing completed')
    },
  });
  const formatStatements = (rawStatements) => {

    // First filter by date if dates are provided
    const filteredStatements = rawStatements.filter(statement => {
      if (!dateFilter.startDate && !dateFilter.endDate) return true;

      const statementDate = new Date(statement.date).getTime();
      const startDate = dateFilter.startDate ? new Date(dateFilter.startDate).getTime() : 0;
      const endDate = dateFilter.endDate ? new Date(dateFilter.endDate).getTime() : Date.now();

      // If only start date is provided
      if (dateFilter.startDate && !dateFilter.endDate) {
        return statementDate >= startDate;
      }
      // If only end date is provided
      if (!dateFilter.startDate && dateFilter.endDate) {
        return statementDate <= endDate;
      }
      // If both dates are provided
      return statementDate >= startDate && statementDate <= endDate;
    });

    // Then format the filtered statements
    return filteredStatements.map(statement => {
      // Format date
      const formattedDate = new Date(statement.date).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });

      // Common fields
      const baseStatement = {
        ...statement,
        date: formattedDate,
        originalDate: statement.date,
        newBalance: statement.newBalance || 0
      };

      switch (statement.type) {
        case 'invoice':
          return {
            ...baseStatement,
            description: `Invoice #${statement.invoiceNumber}`,
            debit: statement.amount,
            credit: 0,
            isInvoice: true,
            paymentStatus: statement.paymentStatus || 'unpaid'
          };

        case 'invoice_update':
          // For updates, show the net effect (don't create separate credit entries)
          return {
            ...baseStatement,
            description: `Invoice Update #${statement.invoiceNumber}`,
            debit: statement.newAmount > statement.previousAmount ?
              statement.newAmount - statement.previousAmount : 0,
            credit: statement.newAmount < statement.previousAmount ?
              statement.previousAmount - statement.newAmount : 0,
            isUpdate: true,
            paymentStatus: statement.paymentStatus,
            // Include the full amount for reference
            originalAmount: statement.previousAmount,
            currentAmount: statement.newAmount
          };

        case 'reversal':
          return {
            ...baseStatement,
            description: `Reversal #${statement.invoiceNumber}`,
            debit: 0,
            credit: statement.originalAmount,
            isReversal: true,
            paymentStatus: 'reversed'
          };

        case 'payment':
          // Skip payment records that are actually invoice adjustments
          if (statement.receiptNumber?.startsWith('ADJ-')) {
            return null;
          }
          return {
            ...baseStatement,
            description: statement.receiptNumber ?
              `Payment ${statement.receiptNumber}` : 'Payment',
            debit: 0,
            credit: statement.amount,
            isPayment: true,
            paymentStatus: 'paid'
          };
        case 'opening_balance':
          return {
            ...baseStatement,
            description: 'Opening Balance',
            debit: statement.amount > 0 ? statement.amount : 0,
            credit: statement.amount < 0 ? Math.abs(statement.amount) : 0,
            isOpeningBalance: true,
            paymentStatus: 'paid'
          };
        default:
          return baseStatement;
      }
    })
      .filter(statement => statement !== null) // Remove any null entries
      //@ts-ignore
      .sort((a, b) => new Date(a.originalDate) - new Date(b.originalDate));
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="p-6 border-b border-gray-200 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          Customer Directory
        </h2>
        <div className="relative w-full md:w-64">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <svg className="h-5 w-5 text-gray-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
            </svg>
          </div>
          <input
            type="text"
            placeholder="Search by name, NIC or phone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {/* ... existing table headers ... */}
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">NIC</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Phone</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Balance</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Area</th>
              <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Statements</th>
              <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredCustomers.map((customer, index) => (
              <tr key={index} className="hover:bg-gray-50">
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                      <span className="text-blue-600 font-medium">{customer.name?.charAt(0)}</span>
                    </div>
                    <div className="ml-4">
                      <div className="text-sm font-medium text-gray-900">{customer.name}</div>
                      <div className="text-sm text-gray-500">{customer.email}</div>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{customer.nic || '-'}</td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{customer.phone}</td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${customer.balance && customer.balance >= 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                    Rs.{sliceNumber(customer.balance)}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{customer.area || '-'}</td>
                <td className="px-6 py-4 whitespace-nowrap text-center text-sm font-medium">
                  <button
                    onClick={() => handleViewStatements(customer)}
                    className="text-blue-600 hover:text-blue-900"
                    disabled={isLoadingStatements}
                  >
                    {isLoadingStatements && selectedCustomer?._id === customer._id ? (
                      'Loading...'
                    ) : (
                      'View'
                    )}
                  </button>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-center text-sm font-medium">
                  <button
                    onClick={() => handleDelete(customer._id as string)}
                    className="text-rose-600 hover:text-rose-900"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Statements Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-6xl w-full max-h-[90vh] overflow-auto">
            <div className="p-6 border-b border-gray-200 flex justify-between items-center">
              <h3 className="text-lg font-medium text-gray-900">
                Statements for {selectedCustomer?.name}
              </h3>
              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2">
                  <label htmlFor="startDate" className="text-sm text-gray-600">From:</label>
                  <input
                    type="date"
                    id="startDate"
                    value={dateFilter.startDate}
                    onChange={(e) => setDateFilter({ ...dateFilter, startDate: e.target.value })}
                    className="border border-gray-300 rounded px-2 py-1 text-sm"
                  />
                </div>
                <div className="flex items-center space-x-2">
                  <label htmlFor="endDate" className="text-sm text-gray-600">To:</label>
                  <input
                    type="date"
                    id="endDate"
                    value={dateFilter.endDate}
                    onChange={(e) => setDateFilter({ ...dateFilter, endDate: e.target.value })}
                    className="border border-gray-300 rounded px-2 py-1 text-sm"
                  />
                </div>
                <button
                  onClick={() => { setDateFilter({ startDate: '', endDate: '' }) }}
                  className="px-3 py-1 bg-blue-500 text-white rounded text-sm hover:bg-blue-600"
                >
                  clear
                </button>
              </div>
              <button
                onClick={closeModal}
                className="text-gray-400 hover:text-gray-500"
              >
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6">
              {statements.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No statements found for this customer
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Description</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Details</th>
                          <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Credit</th>
                          <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Debit</th>
                          <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Balance</th>
                        </tr>
                      </thead>

                      <tbody className="bg-white divide-y divide-gray-200">
                        {formatStatements(statements).map((statement, index) => (
                          <tr key={index} className={`hover:bg-gray-50 ${statement.paymentStatus === 'paid' ? 'bg-green-50' :
                            statement.isReversal ? 'bg-red-50' :
                              statement.isUpdate ? 'bg-blue-50' : ''
                            }`}>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {statement.date}
                              {statement.paymentStatus === 'paid' && !statement.isUpdate && (
                                <span className="ml-1 text-green-600">✓</span>
                              )}
                            </td>

                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {statement.isOpeningBalance ? (
                                <span className="text-purple-500">{statement.description}</span>
                              ) : statement.isReversal ? (
                                <span className="text-red-500">{statement.description}</span>
                              ) : statement.isUpdate ? (
                                <span className="text-blue-500">{statement.description}</span>
                              ) : statement.isPayment ? (
                                <span className="text-green-500">{statement.description}</span>
                              ) : (
                                <span>{statement.description}</span>
                              )}
                            </td>

                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                              {statement.isInvoice && (
                                <div className="text-xs">
                                  {statement.items?.map((item, i) => (
                                    <div key={i}>
                                      {item.qty} x {item.name}
                                    </div>
                                  ))}
                                  {statement.loadingCost > 0 && (
                                    <div>Loading: {statement.loadingCost.toLocaleString()}</div>
                                  )}
                                </div>
                              )}
                              {statement.isUpdate && (
                                <div className="text-xs">
                                  <div>Previous: Rs. {statement.previousAmount.toLocaleString()}</div>
                                  <div>New: Rs. {statement.newAmount.toLocaleString()}</div>
                                  {statement.difference !== 0 && (
                                    <div className={statement.difference > 0 ? 'text-red-500' : 'text-green-500'}>
                                      {statement.difference > 0 ? 'credit' : 'debit'}: Rs. {Math.abs(statement.difference).toLocaleString()}
                                    </div>
                                  )}
                                </div>
                              )}
                              {statement.isPayment && statement.notes && (
                                <div className="text-xs">{statement.notes}</div>
                              )}
                            </td>

                            <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-red-600">
                              {statement.debit > 0 ? `Rs. ${statement.debit.toLocaleString()}` : '-'}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-right text-green-600">
                              {statement.credit > 0 ? `Rs. ${statement.credit.toLocaleString()}` : '-'}
                            </td>


                            <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-medium">
                              <span className={statement.newBalance >= 0 ? 'text-blue-600' : 'text-red-600'}>
                                Rs. {Math.abs(statement.newBalance).toLocaleString()}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4 flex justify-end">
                    <button
                      onClick={() => {
                        setPrintData({
                          customerName: selectedCustomer?.name,
                          statements: formatStatements(statements),
                          totalCredit: formatStatements(statements).reduce((sum, st) => sum + (st.credit || 0), 0),
                          totalDebit: formatStatements(statements).reduce((sum, st) => sum + (st.debit || 0), 0),
                          finalBalance: selectedCustomer?.balance
                        });
                        setTimeout(() => {
                          handlePrint();
                        }, 500);
                      }}
                      className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600"
                    >
                      Print Statement
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex justify-end">
              <button
                onClick={closeModal}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
              >
                Close
              </button>
            </div>
          </div>
          {
            printData && (
              <ViewRecievePrint
                receiptNumber={printData.receiptNumber}
                customerName={printData.customerName}
                amount={printData.amount}
                date={printData.date}
                paymentMethod={printData.paymentMethod}
                previousBalance={printData.previousBalance}
                newBalance={printData.newBalance}
                close={() => setPrintData({})}
              />
            )
          }
          <div style={{ display: 'none' }}>
            <div ref={printRef}>
              <ViewRecievePrint
                receiptNumber={printData.receiptNumber}
                customerName={printData.customerName}
                amount={printData.amount}
                date={printData.date}
                paymentMethod={printData.paymentMethod}
                previousBalance={printData.previousBalance}
                newBalance={printData.newBalance}
                close={() => setPrintData({})}
              />
            </div>
          </div>

          <div style={{ display: 'none' }}>
            <div ref={printRef}>
              <PrintableStatement
                customerName={selectedCustomer?.name}
                statements={formatStatements(statements)}
                customerBalance={selectedCustomer?.balance}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


const PrintableStatement = React.forwardRef(({ statements, customerName, customerBalance }: any, ref: any) => {
  // Calculate how many rows fit on half an A4 page
  const ROWS_PER_PAGE = 10; // Adjust based on your actual printer requirements
  const pageChunks = [];
  let currentChunk: any[] = [];

  // Group statements into pages, ensuring multi-line statements stay together
  statements.forEach((statement: any) => {
    // Estimate the number of lines this statement will take (1 for payment, more for items)
    const lines = statement.type === 'credit' ? 1 : Math.max(1, statement.items?.length || 1);

    // If adding this statement would exceed the page limit, start a new page
    if (currentChunk.length + lines > ROWS_PER_PAGE) {
      pageChunks.push(currentChunk);
      currentChunk = [];
    }

    currentChunk.push(statement);
  });

  // Add the last chunk if it's not empty
  if (currentChunk.length > 0) {
    pageChunks.push(currentChunk);
  }

  // Calculate totals
  const totalCredit = statements.reduce((sum: number, st: any) => sum + st.credit, 0);
  const totalDebit = statements.reduce((sum: number, st: any) => sum + st.debit, 0);
  const finalBalance = customerBalance;

  return (
    <div ref={ref} className="print-statement" style={{
      fontFamily: 'Arial, sans-serif',
      fontSize: '12px'
    }}>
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

      {pageChunks.map((chunk, pageIndex) => (
        <div key={pageIndex} className="page">
          {/* Header */}
          <div style={{
            marginBottom: '10px',
            borderBottom: '1px solid #000',
            paddingBottom: '5px'
          }}>
            <h2 style={{
              textAlign: 'center',
              margin: '0 0 5px 0',
              fontSize: '12px',
              fontWeight: 'bold'
            }}>
              Customer Statement
            </h2>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '11px'
            }}>
              <div><strong>Customer:</strong> {customerName}</div>
              <div>Page: {pageIndex + 1} of {pageChunks.length}</div>
            </div>
          </div>

          {/* Statement Table */}
          <table>
            <thead>
              <tr>
                <th style={{ width: '15%' }}>Date</th>
                <th style={{ width: '25%' }}>Description</th>
                <th style={{ width: '15%' }}>Item Amount/Load</th>
                <th style={{ width: '10%' }}>Invoice #</th>
                <th style={{ width: '12%', textAlign: 'right' }}>Debit</th>
                <th style={{ width: '12%', textAlign: 'right' }}>Credit</th>
                <th style={{ width: '12%', textAlign: 'right' }}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {chunk.map((statement, index) => (
                <tr key={index}>
                  <td>{statement.date}</td>
                  <td className="description-cell">
                    {statement.isOpeningBalance ? (
                      <span className="text-purple-500">{statement.description}</span>
                    ) : statement.isReversal ? (
                      <span className="text-red-500">{statement.description}</span>
                    ) : statement.isUpdate ? (
                      <span className="text-blue-500">{statement.description}</span>
                    ) : statement.isPayment ? (
                      <span className="text-green-500">{statement.description}</span>
                    ) : (
                      <span>{statement.description}</span>
                    )}
                  </td>
                  <td className="description-cell">
                    {statement.isInvoice && (
                      <div className="text-[10px]">
                        {statement.items?.map((item, i) => (
                          <div key={i}>
                            {item.qty} x {item.name}
                          </div>
                        ))}
                        {statement.loadingCost > 0 && (
                          <div>Loading: {statement.loadingCost.toLocaleString()}</div>
                        )}
                      </div>
                    )}
                    {statement.isUpdate && (
                      <div className="text-[10px]">
                        <div>Previous: Rs. {statement.previousAmount.toLocaleString()}</div>
                        <div>New: Rs. {statement.newAmount.toLocaleString()}</div>
                        {statement.difference !== 0 && (
                          <div className={statement.difference > 0 ? 'text-red-500' : 'text-green-500'}>
                            {statement.difference > 0 ? 'credit' : 'debit'}: Rs. {Math.abs(statement.difference).toLocaleString()}
                          </div>
                        )}
                      </div>
                    )}
                    {statement.isPayment && statement.notes && (
                      <div className="text-[10px]">{statement.notes}</div>
                    )}
                  </td>
                  <td>{statement.invoiceNumber}</td>
                  <td style={{ textAlign: 'right', color: statement.credit > 0 ? 'green' : '' }}>
                    {statement.credit > 0 ? `Rs. ${statement.credit.toLocaleString()}` : '-'}
                  </td>
                  <td style={{ textAlign: 'right', color: statement.debit > 0 ? 'red' : '' }}>
                    {statement.debit > 0 ? `Rs. ${statement.debit.toLocaleString()}` : '-'}
                  </td>
                  
                  <td style={{ textAlign: 'right', color: statement.debit > 0 ? 'red' : '' }}>
                    <span className={statement.newBalance >= 0 ? 'text-blue-600' : 'text-red-600'}>
                      Rs. {Math.abs(statement.newBalance).toLocaleString()}
                    </span>
                  </td>

                </tr>
              ))}
            </tbody>
          </table>

          {/* Footer - Only show totals on last page */}
          {pageIndex === pageChunks.length - 1 && (
            <div style={{
              marginTop: '10px',
              borderTop: '1px solid #000',
              paddingTop: '5px',
              fontSize: '12px'
            }}>
              <div style={{ float: 'right', textAlign: 'right' }}>
                <div><strong>Total Debit</strong> Rs. {totalCredit.toLocaleString()}</div>
                <div><strong>Total Credit:</strong> Rs. {totalDebit.toLocaleString()}</div>
                <div><strong>Final Balance:</strong> Rs. {Math.abs(finalBalance).toLocaleString()}</div>
              </div>
              <div style={{ clear: 'both' }}></div>
              <div style={{ marginTop: '10px', fontSize: '10px' }}>
                Printed on: {new Date().toLocaleDateString()} at {new Date().toLocaleTimeString()}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
});
export default CustomerDirectory;