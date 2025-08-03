import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { useReactToPrint } from 'react-to-print';
import ViewPrint from '../../components/ViewPrint';
import CustomerView from '../../components/CustomerView';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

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

const SalesHistory = () => {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sales, setSales] = useState<Sale[]>([]);
  const [filteredSales, setFilteredSales] = useState<Sale[]>([]);
  const [timeRange, setTimeRange] = useState('');
  const [dateFilter, setDateFilter] = useState({
    startDate: '',
    endDate: ''
  });
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [customers, setCustomers] = useState<{ _id: string, name: string }[]>([]);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const printRef = React.useRef<HTMLDivElement>(null);
  const [printData, setPrintData] = useState<any>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [editingSale, setEditingSale] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [currentSale, setCurrentSale] = useState<any>(null);
  const [originalInvoice, setOriginalInvoice] = useState<any>(null);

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

  useEffect(() => {
    setDateFilter({ startDate: '', endDate: '' })
  }, [activeTab])


  // Utility to check if two dates fall on the same calendar day (local time)
  const isSameDay = (d1: Date, d2: Date) =>
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate();

  // Apply filters based on selected options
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

    // 3. Customer Filter
    if (selectedCustomer) {
      //@ts-ignore
      filtered = filtered.filter(sale => sale.customerId === selectedCustomer._id);
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(sale =>
        sale.invoiceNumber.toString().includes(query)
      );
    }

    setFilteredSales(filtered);
  }, [sales, timeRange, dateFilter, selectedCustomer, searchQuery]);

  const prepareChartData = () => {
    const today = new Date();
    const labels = [];
    const data = [];

    if (timeRange === 'today') {
      // Group by hour for today
      for (let i = 0; i < 24; i++) {
        labels.push(`${i}:00`);
        const hourSales = filteredSales.filter(sale => {
          const saleHour = new Date(sale.date).getHours();
          return saleHour === i;
        });
        data.push(hourSales.reduce((sum, sale) => sum + sale.total, 0));
      }
    } else if (timeRange === 'week') {
      // Group by day for week (last 7 days)
      for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(today.getDate() - i);
        labels.push(date.toLocaleDateString('en-US', { weekday: 'short' }));
        const dateStr = date.toISOString().split('T')[0];
        const daySales = filteredSales.filter(sale => sale.date.includes(dateStr));
        data.push(daySales.reduce((sum, sale) => sum + sale.total, 0));
      }
    } else {
      // Group by day for month (last 30 days)
      for (let i = 29; i >= 0; i--) {
        const date = new Date();
        date.setDate(today.getDate() - i);
        labels.push(date.getDate());
        const dateStr = date.toISOString().split('T')[0];
        const daySales = filteredSales.filter(sale => sale.date.includes(dateStr));
        data.push(daySales.reduce((sum, sale) => sum + sale.total, 0));
      }
    }

    return {
      labels,
      datasets: [
        {
          label: 'Sales Amount (Rs.)',
          data,
          borderColor: 'rgb(59, 130, 246)',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          fill: true,
          tension: 0.3
        }
      ]
    };
  };
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const printInvoice = async (sale) => {
    try {
      console.log(sale);
      setPrintData(sale);
      setTimeout(() => {
        handlePrint();
      }, 300);
    } catch (error) {
      console.log(error);
    }
  }

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    onAfterPrint: () => {
      setPrintData({});
      console.log('Printing completed')
    },
  });

  const deleteAllSales = async () => {
    try {
      const confirmed = await window.ipc.invoke('confirm-dialog', {
        message: 'Are you sure you want to delete all sales?'
      });
      if (!confirmed) return;

      await window.ipc.invoke('delete-all-invoices');
      await window.ipc.invoke('show-notification', {
        title: 'Success',
        body: 'All sales deleted successfully!'
      });
      fetchSales();
    } catch (err) {
      alert('Failed to delete sales');
      console.error(err);
    }
  }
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
      })
      fetchSales();
    }
    catch (err) {
      await window.ipc.invoke('show-notification', {
        title: 'Failure',
        body: 'Failed to delete invoice'
      })
      console.error(err);
    }
  }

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

  // Add this state to your component


  // Add these functions for handling edit operations
  const handleEditClick = (sale: Sale) => {
    setCurrentSale(sale);
    setOriginalInvoice(sale);
    setIsEditModalOpen(true);
  };

  const handleSaleUpdate = async (updatedSale: Sale) => {
    const confirm = await window.ipc.invoke('confirm-dialog', {
      message: 'Are you sure you want to update this invoice?'
    });
    if (!confirm) return;

    setIsLoading(true);
    try {
      const result = await window.ipc.invoke('update-invoice-with-balance-stock', {
        newInvoice: updatedSale,
        originalInvoice
      });

      if (result.success) {
        await window.ipc.invoke('show-notification', {
          title: 'Success',
          body: 'Invoice updated successfully!'
        });
        await fetchSales();
        setIsEditModalOpen(false);
      } else {
        // Show specific error message from backend
        await window.ipc.invoke('show-notification', {
          title: 'Cannot Update Invoice',
          body: result.message || 'This invoice cannot be updated',
          type: 'error'
        });
      }
    } catch (err) {
      console.error('Failed to update sale:', err);
      await window.ipc.invoke('show-notification', {
        title: 'Error',
        body: err.message || 'Failed to update invoice',
        type: 'error'
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleItemRemove = (index: number) => {
    if (!currentSale) return;

    const updatedItems = [...currentSale.items];
    const removedItem = updatedItems[index]; // Store the item being removed
    updatedItems.splice(index, 1);
    updatedItems[index] = {
      _id: removedItem._id,
      name: removedItem.name,
      width: removedItem.width,
      height: removedItem.height,
      gm: removedItem.gm,
      company: removedItem.company,
      type: removedItem.type,
      amount: 0,
      qty: 0,
      std: 0,
      rate: 0
    };

    // Recalculate total
    const itemsTotal = updatedItems.reduce((sum, item) => sum + item.amount, 0);
    const updatedTotal = itemsTotal;

    // Calculate customer balance changes
    const prevBalance = currentSale.customerPrevBalance || 0;
    let newBalance = prevBalance;

    if (currentSale.saleType === 'loan') {
      // For loan sales, subtract the removed item's amount from the balance
      const totalDifference = updatedTotal - currentSale.total;
      newBalance = currentSale.customerNewBalance + totalDifference;
    } else {
      // For cash sales, balance remains the same
      newBalance = prevBalance;
    }

    const newLoadingCost = (removedItem.qty * currentSale.loadingRate) - currentSale.loadingCost

    setCurrentSale({
      ...currentSale,
      items: updatedItems,
      loadingPcs: currentSale.loadingPcs - removedItem.qty,
      loadingCost: Math.abs(newLoadingCost),
      total: Math.ceil(updatedTotal),
      customerNewBalance: Math.ceil(newBalance)
    });
  };

  console.log(currentSale)
  const handleItemChange = (index: number, field: string, value: any) => {
    if (!currentSale) return;

    const updatedItems = [...currentSale.items];
    const itemToUpdate = { ...updatedItems[index] };

    // Update the field
    itemToUpdate[field] = value;

    // Recalculate rate if std or qty changes
    if (field === 'std' || field === 'qty') {
      // Use the item's own dimensions since they're already in the item object
      const base = itemToUpdate.type === 'paper' ? 3100 : 15500;
      const paperSize = (itemToUpdate.width * itemToUpdate.height * itemToUpdate.gm) / base;
      itemToUpdate.rate = paperSize * itemToUpdate.std;
    }

    // Recalculate amount if quantity, rate, or std changes
    if (field === 'qty' || field === 'rate' || field === 'std') {
      itemToUpdate.amount = itemToUpdate.qty * itemToUpdate.rate;
    }

    updatedItems[index] = itemToUpdate;

    // Calculate new loading cost (based on total qty of all items)
    const totalQty = updatedItems.reduce((sum, item) => sum + item.qty, 0);
    const newLoadingCost = totalQty * currentSale.loadingRate;

    // Calculate items total
    const itemsTotal = updatedItems.reduce((sum, item) => sum + item.amount, 0);
    const updatedTotal = itemsTotal + newLoadingCost;

    // Calculate customer balance changes
    const prevBalance = currentSale.customerPrevBalance || 0;
    let newBalance = prevBalance;

    if (currentSale.saleType === 'loan') {
      const totalDifference = updatedTotal - currentSale.total;
      newBalance = (currentSale.customerNewBalance || 0) + totalDifference;
    }

    setCurrentSale({
      ...currentSale,
      loadingPcs: totalQty,
      loadingCost: newLoadingCost,
      customerNewBalance: Math.ceil(newBalance),
      items: updatedItems,
      total: Math.ceil(updatedTotal)
    });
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
        // Show specific error message from backend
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
    setTimeRange('');
    fetchSales();
  };

  return (
    <div className="flex min-h-screen bg-gray-50 ">
      {/* Sidebar */}
      <div className="w-64 bg-gray-800 text-white p-4 flex flex-col">
        <div className="mb-8">
          <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Sales History
          </h2>
        </div>

        <nav className="space-y-1 flex-1">
          <button
            onClick={() => router.push('/home')}
            className="w-full flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md text-gray-300 hover:bg-gray-700 hover:text-white"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M9.707 14.707a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 1.414L7.414 9H15a1 1 0 110 2H7.414l2.293 2.293a1 1 0 010 1.414z" clipRule="evenodd" />
            </svg>
            Go Back
          </button>

          <button
            onClick={() => setActiveTab('dashboard')}
            className={`w-full flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md ${activeTab === 'dashboard' ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" />
            </svg>
            Sales Dashboard
          </button>

          <button
            onClick={() => { setActiveTab('all-sales'); clearFilters() }}
            className={`w-full flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md ${activeTab === 'all-sales' ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            All Sales
          </button>

          <button
            onClick={() => { setActiveTab('customer-sales'); clearFilters() }}
            className={`w-full flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md ${activeTab === 'customer-sales' ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v1h8v-1zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-1a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v1h-3zM4.75 12.094A5.973 5.973 0 004 15v1H1v-1a3 3 0 013.75-2.906z" />
            </svg>
            Customer Sales
          </button>
          <button
            onClick={() => { deleteAllSales(); setActiveTab('empty-sales') }}
            className={`w-full flex items-center gap-2 px-4 py-2 text-sm font-medium  rounded-md ${activeTab === 'empty-sales' ? 'bg-blue-600 text-white' : 'text-red-300 hover:bg-red-700 hover:text-red'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v1h8v-1zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-1a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v1h-3zM4.75 12.094A5.973 5.973 0 004 15v1H1v-1a3 3 0 013.75-2.906z" />
            </svg>
            Empty Sales
          </button>
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-6">
        {activeTab === 'dashboard' ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                Sales Dashboard
              </h2>
              <div className="mt-4 flex gap-4">
                <button
                  onClick={() => setTimeRange('today')}
                  className={`px-4 py-2 rounded-md ${timeRange === 'today' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                >
                  Today
                </button>
                <button
                  onClick={() => setTimeRange('week')}
                  className={`px-4 py-2 rounded-md ${timeRange === 'week' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                >
                  This Week
                </button>
                <button
                  onClick={() => setTimeRange('month')}
                  className={`px-4 py-2 rounded-md ${timeRange === 'month' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                >
                  This Month
                </button>
              </div>
            </div>
            <div className="p-6">
              <div className="h-96">
                <Line
                  data={prepareChartData()}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        position: 'top',
                      },
                      title: {
                        display: true,
                        text: `Sales ${timeRange === 'today' ? 'Today' : timeRange === 'week' ? 'This Week' : 'This Month'}`,
                      },
                    },
                  }}
                />
              </div>
            </div>
          </div>
        ) : activeTab === 'all-sales' ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            {/* Header Section */}
            <div className="p-6 border-b border-gray-200 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                All Sales
              </h2>

              {/* Filters Section */}
              <div className="flex flex-col w-full md:w-auto gap-4">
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
            <div className="overflow-x-auto overflow-scroll h-screen">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invoice #</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Customer</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Items</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                    <th scope="col" className=" flex items-center justify-center px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>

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
                        <td className="flex items-center justify-between px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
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
                            onClick={() => handleEditClick(sale)}
                            className="text-gray-600 hover:text-gray-900 px-2 py-1 rounded hover:bg-gray-50 transition-colors"
                          >
                            Edit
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
        ) : (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 ">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                Customer Sales
              </h2>
              <div className="mt-4 flex flex-col md:flex-row gap-4">
                <div>
                  <button
                    onClick={() => setShowCustomerModal(true)}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors shadow-sm"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                    </svg>
                    {/**@ts-ignore*/}
                    {selectedCustomer ? selectedCustomer.name : "Choose"}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-gray-700">From:</label>
                  <input
                    type="date"
                    value={dateFilter.startDate}
                    onChange={(e) => setDateFilter({ ...dateFilter, startDate: e.target.value })}
                    className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-gray-700">To:</label>
                  <input
                    type="date"
                    value={dateFilter.endDate}
                    onChange={(e) => setDateFilter({ ...dateFilter, endDate: e.target.value })}
                    className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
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
                <div className="flex items-center gap-2 text-blue-700 hover:text-blue-400">
                  <button onClick={() => setSelectedCustomer(null)}>clear</button>
                </div>
              </div>
            </div>
            <div className="overflow-x-auto overflow-scroll h-screen">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invoice #</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Customer</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Items</th>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                    <th scope="col" className="flex items-center justify-center px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredSales.length > 0 ? (
                    filteredSales.map((sale) => (
                      <tr key={sale._id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{sale.invoiceNumber}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{sale.customerName}</td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full capitalize ${sale.saleType === 'cash'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-blue-100 text-blue-800'
                            }`}>
                            {sale.saleType}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDate(sale.date)}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {sale.items.length} items
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          Rs. {sale.total.toLocaleString()}
                        </td>
                        <td className="flex items-center justify-between px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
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
                            onClick={() => handleEditClick(sale)}
                            className="text-gray-600 hover:text-gray-900 px-2 py-1 rounded hover:bg-gray-50 transition-colors"
                          >
                            Edit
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
                      <td colSpan={5} className="px-6 py-4 text-center text-sm text-gray-500">
                        {selectedCustomer ? 'No sales found for this customer.' : 'Please select a customer to view sales.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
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
          </div>

        )}
      </div>
      {
        printData && (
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
            close={() => setPrintData({})}
          />
        )

      }
      <div style={{ display: 'none' }}>
        <div ref={printRef}>
          <ViewPrint
            invoiceNumber={printData.invoiceNumber}
            customerName={printData.customerName}
            customerId={printData.customerId}
            customerPrevBalance={printData.customerPrevBalance}
            customerNewBalance={printData.customerNewBalance}
            saleType={printData.saleType}
            items={printData.items}
            loadingCost={printData.loadingCost}
            total={printData.total}
            date={printData.date}
          />
        </div>
      </div>
      {/* Edit Sale Modal */}
      {isEditModalOpen && currentSale && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">Edit Invoice #{currentSale.invoiceNumber}</h3>
                <button
                  onClick={() => setIsEditModalOpen(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="mb-4">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="font-medium">Customer: {currentSale.customerName || 'Walk-in Customer'}</h4>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">Date:</span>
                    <input
                      type="date"
                      value={currentSale.date.split('T')[0]}
                      onChange={(e) => setCurrentSale({ ...currentSale, date: e.target.value })}
                      className="border rounded px-2 py-1 text-sm"
                    />
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Sale Type</label>
                  <div className="flex gap-4">
                    <label className="inline-flex items-center">
                      <input
                        type="radio"
                        className="form-radio"
                        name="saleType"
                        value="cash"
                        checked={currentSale.saleType === 'cash'}
                        onChange={() => setCurrentSale({ ...currentSale, saleType: 'cash' })}
                      />
                      <span className="ml-2">Cash</span>
                    </label>
                    <label className="inline-flex items-center">
                      <input
                        type="radio"
                        className="form-radio"
                        name="saleType"
                        value="loan"
                        checked={currentSale.saleType === 'loan'}
                        onChange={() => setCurrentSale({ ...currentSale, saleType: 'loan' })}
                      />
                      <span className="ml-2">Loan</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="mb-6">
                <h4 className="font-medium mb-2">Items</h4>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Qty</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Std</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Action</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {currentSale.items.map((item, index) => (
                        <tr key={index}>
                          <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-900">
                            <input
                              disabled={true}
                              type="text"
                              value={item.name}
                              onChange={(e) => handleItemChange(index, 'name', e.target.value)}
                              className="border rounded px-2 py-1 text-sm w-full"
                            />
                          </td>

                          <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                            <input
                              type="number"
                              min={0}
                              value={item.qty}
                              onChange={(e) => handleItemChange(index, 'qty', parseInt(e.target.value))}
                              className="border rounded px-2 py-1 text-sm w-16"
                            />
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                            <input
                              type="number"
                              min={0}
                              value={item.std}
                              onChange={(e) => handleItemChange(index, 'std', parseInt(e.target.value))}
                              className="border rounded px-2 py-1 text-sm w-16"
                            />
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                            <input
                              disabled={true}
                              type="number"
                              value={item.rate}
                              onChange={(e) => handleItemChange(index, 'rate', parseFloat(e.target.value))}
                              className="border rounded px-2 py-1 text-sm w-20"
                            />
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                            Rs. {item.amount.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">
                            <button
                              onClick={() => handleItemRemove(index)}
                              className="text-red-600 hover:text-red-800"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="mb-4">
                <div className="flex justify-between items-center mb-2">
                  <div className="w-1/2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Loading Cost</label>
                    <input
                      type="number"
                      disabled={true}
                      min={0}
                      value={currentSale.loadingCost}
                      onChange={(e) => setCurrentSale({
                        ...currentSale,
                        loadingCost: parseFloat(e.target.value),
                        total: currentSale.items.reduce((sum, item) => sum + item.amount, 0) + parseFloat(e.target.value)
                      })}
                      className="border rounded px-2 py-1 text-sm w-32"
                    />
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-600">Items Total: Rs. {currentSale.items.reduce((sum, item) => sum + item.amount, 0).toLocaleString('en-IN')}</p>
                    <p className="text-lg font-semibold">Grand Total: Rs. {currentSale.total.toLocaleString('en-IN')}</p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleSaleUpdate(currentSale)}
                  disabled={isLoading}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  {isLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SalesHistory;