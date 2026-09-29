// Sales UI with Keyboard Navigation
import React, { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import StockView from '../../components/StockView';
import CustomerView from '../../components/CustomerView';
import Link from 'next/link';
import ViewPrint from '../../components/ViewPrint';
import ReactToPrint, { useReactToPrint } from 'react-to-print';
import { randomUUID, UUID } from 'crypto';
import DelieveryPrint from '../../components/DelieveryPrint';
import EditSaleModal from '../../components/EditSaleModal';

const sidebaritems = [
  // { name: 'New Product', link: "/addproduct" },
  // { name: 'View Invoices', link: "/" },
  // { name: 'Customers', link: "/customers" },
];

export default function Sales() {
  const printRef = useRef<HTMLDivElement>(null);
  const printRef2 = useRef<HTMLDivElement>(null);
  const [invoiceNumber, setInvoiceNumber] = useState<any>(0);
  const [saleType, setSaleType] = useState('cash');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerBalance, setCustomerBalance] = useState(0);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [qty, setQty] = useState(null);
  const [std, setStd] = useState(null);
  const [items, setItems] = useState([]);
  const [loadingPcs, setLoadingPcs] = useState(null);
  const [loadingRate, setLoadingRate] = useState(null);
  const [showStockModal, setShowStockModal] = useState(false);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [showPrint, setShowPrint] = useState(false);
  const [printData, setPrintData] = useState<any>({});
  const [showDelieveryModal, setShowDelieveryModal] = useState(false);
  const [date, setDate] = useState(null);
  const [activeField, setActiveField] = useState('saleType'); // Track active field for keyboard nav
  const [focusedItemIndex, setFocusedItemIndex] = useState(-1); // Track focused item in table
  // A saved invoice remains on screen so it can be corrected and printed again.
  const [isInvoiceSaved, setIsInvoiceSaved] = useState(false);

  // Refs for focus management
  const saleTypeRef = useRef(null);
  const customerButtonRef = useRef(null);
  const customerNameRef = useRef(null);
  const productButtonRef = useRef(null);
  const qtyRef = useRef(null);
  const stdRef = useRef(null);
  const addProductRef = useRef(null);
  const loadingRateRef = useRef(null);
  const previewButtonRef = useRef(null);
  const printButtonRef = useRef(null);
  const deliveryButtonRef = useRef(null);
  const itemTableRef = useRef(null);


  useEffect(() => {
    const fetchInvoiceNumber = async () => {
      try {
        const nextNumber: number = await window.ipc.invoke('get-next-invoice-number');
        setInvoiceNumber(nextNumber);
      } catch (error) {
        console.error("Failed to fetch invoice number:", error);
        setInvoiceNumber(1);
      }
    };
    fetchInvoiceNumber();
  }, [std, qty]);

  useEffect(() => {
    // Focus the first field when component mounts
    if (saleTypeRef.current) {
      saleTypeRef.current.focus();
    }
  }, []);

  useEffect(() => {
    if (selectedProduct) {
      setStd(selectedProduct.std);
      if (qtyRef.current) {
        qtyRef.current.focus();
      }
    }
  }, [selectedProduct]);

  useEffect(() => {
    if (items.length > 0 && focusedItemIndex === -1) {
      // When items are added, focus the first item
      setFocusedItemIndex(0);
    }
  }, [items]);

  const calculateRate = (product, std, qty) => {
    const base = product.type === 'paper' ? 3100 : 15500;
    const paperSize = (product.width * product.height * product.gm / base);
    const rate = (paperSize * std) * qty;
    return rate;
  };

  const handleAddProduct = () => {
    setShowStockModal(false);
    const n_qty = +qty;
    const n_std = +std;
    setQty(n_qty);
    setStd(n_std);

    if (!selectedProduct || qty <= 0 || std <= 0) return;
    const rate = calculateRate(selectedProduct, std, qty);
    const newItem = {
      ...selectedProduct,
      qty: parseInt(qty),
      std: parseInt(std),
      rate: rate / qty,
      amount: rate,
      id: Date.now(),
    };
    setItems([...items, newItem]);
    setSelectedProduct(null);
    setQty(null);
    setStd(null);

    // // Focus back on product selection button
    // if (productButtonRef.current) {
    //   productButtonRef.current.focus();
    // }
  };

  const editProduct = async (id, field, value) => {
    if (field == 'rate') {
      setItems(() => {
        return items.map((item: any) => {
          if (item.id === id) {
            item.rate = parseInt(value);
            item.amount = item.rate * item.qty;
            return item;
          }
          return item;
        });
      })
      return;
    }

    setItems(items.map((item: any) => {
      if (item.id === id) {
        item[field] = parseInt(value);
        const newRate = calculateRate(item, item.std, item.qty);
        item.rate = newRate / item.qty;
        item.amount = newRate;
        return item;
      }
      return item;
    }));
  }

  const handleDelete = (id) => {
    setItems(items.filter(i => i.id !== id));
    // Adjust focus index after deletion
    if (focusedItemIndex >= items.length - 1) {
      setFocusedItemIndex(Math.max(0, items.length - 2));
    }
  };

  const totalItemAmount = items.reduce((sum, i) => sum + i.amount, 0);
  const loadingCost = loadingPcs * loadingRate || 0;
  const total = Math.ceil(totalItemAmount + loadingCost);

  const calculateNewBalance = () => {
    if (saleType !== 'loan') return 0;
    return customerBalance + total;
  };

  const handleGenerateInvoice = async (action = 'preview') => {
    if (!items.length) return;

    const newBalance = calculateNewBalance();
    const invoiceData = {
      invoiceNumber,
      customerId: saleType === 'loan' ? customerId : null,
      customerName: customerName,
      saleType,
      items,
      loadingPcs,
      loadingRate: parseInt(loadingRate) || 0,
      loadingCost,
      customerPrevBalance: customerBalance,
      customerNewBalance: Math.ceil(newBalance),
      total,
      date: date ? date : new Date().toISOString(),
      status: 'active', // or 'reversed'
      reversedAt: null, // Date when reversed
      reversalReason: '', // Reason for reversal,
      original_amount: total,
      amountPaid: 0, // Track payments against this invoice
      paymentStatus: 'unpaid', // 'unpaid', 'partial', 'paid'
      createdAt: new Date(),
      loanDetails: saleType === 'loan' ? {
        remainingAmount: total,
        paymentHistory: []
      } : null
    };
    console.log(invoiceData)
    setPrintData(invoiceData);

    if (action === 'preview') {
      setShowPrint(true);
      return;
    }

    try {
      const confirmed = await window.ipc.invoke('confirm-dialog', {
        message: 'Are you sure you want to save this invoice?'
      });
      if (!confirmed) return;

      await window.ipc.invoke('create-full-invoice', {
        invoiceData,
        saleType,
        customerId,
        total,
        items
      });

      setTimeout(() => {
        handlePrint();
      }, 300);

      await window.ipc.invoke('show-notification', {
        title: 'Success',
        body: isInvoiceSaved ? 'Invoice updated successfully!' : 'Invoice saved successfully!'
      });

      // Keep the form and invoice number intact. A later Generate & Print replaces
      // this saved invoice with the corrected values.
      setIsInvoiceSaved(true);
    } catch (err) {
      console.error(err);
      alert(`Error saving invoice: ` + err.message);
    }
  };

  const resetForm = () => {
    setSaleType('cash');
    setQty(null);
    setSelectedProduct(null);
    setStd(null);
    setItems([]);
    setCustomerId('');
    setCustomerName('');
    setCustomerBalance(0);
    setLoadingPcs(null);
    setLoadingRate(null);
    setFocusedItemIndex(-1);
    setIsInvoiceSaved(false);

    const fetchInvoiceNumber = async () => {
      try {
        const nextNumber = await window.ipc.invoke('get-next-invoice-number');
        setInvoiceNumber(nextNumber);
      } catch (error) {
        console.error("Failed to fetch invoice number:", error);
        setInvoiceNumber(1);
      }
    };
    fetchInvoiceNumber();

    // Focus back on sale type
    if (saleTypeRef.current) {
      saleTypeRef.current.focus();
    }
  };

  useEffect(() => {
    if (selectedProduct) {
      setStd(selectedProduct.std);
    }
    if (items) {
      setLoadingPcs(items.reduce((sum, i) => sum + parseInt(i.qty), 0));
    }
  }, [selectedProduct, items]);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Invoice Number_${printData.invoiceNumber}`,
    onAfterPrint: () => {
      setPrintData({});
      setShowPrint(false);
      setShowDelieveryModal(false);
    },
  });

  const handlePrint2 = useReactToPrint({
    contentRef: printRef2,
    onAfterPrint: () => {
      setShowDelieveryModal(false);
    },
  });

  // Keyboard navigation handler
  const handleKeyDown = (e) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        navigateDown();
        break;
      case 'ArrowUp':
        e.preventDefault();
        navigateUp();
        break;
      case 'Enter':
        if (activeField === 'productButton') {
          setShowStockModal(true);
        } else if (activeField === 'customerButton') {
          setShowCustomerModal(true);
        } else if (activeField === 'addProduct') {
          handleAddProduct();
        } else if (activeField === 'previewButton') {
          handleGenerateInvoice('preview');
        } else if (activeField === 'printButton') {
          saleTypeRef.current.focus();
          handleGenerateInvoice('print');
        } else if (activeField === 'deliveryButton') {
          setShowDelieveryModal(true);
          setTimeout(() => { handlePrint2(); }, 1000);
        }
        break;
      case 'Tab':
      case 'ArrowRight':
        if (!e.shiftKey) {
          e.preventDefault();
          navigateDown();
        }
        break;
      case 'Shift':
      case 'ArrowLeft':
        if (e.shiftKey || e.key === 'ArrowLeft') {
          e.preventDefault();
          navigateUp();
        }
        break;
      case 'Escape':
        if (showStockModal) setShowStockModal(false);
        if (showCustomerModal) setShowCustomerModal(false);
        if (showPrint) setShowPrint(false);
        if (showDelieveryModal) setShowDelieveryModal(false);
        break;
      default:
        break;
    }
  };

  const navigateDown = () => {
    switch (activeField) {
      case 'saleType':
        if (saleType === 'loan') {
          setActiveField('customerButton');
          if (customerButtonRef.current) customerButtonRef.current.focus();
        } else {
          setActiveField('customerName');
          if (customerNameRef.current) customerNameRef.current.focus();
        }
        break;
      case 'customerButton':
      case 'customerName':
        setActiveField('productButton');
        if (productButtonRef.current) productButtonRef.current.focus();
        break;
      case 'productButton':
        setActiveField('qty');
        if (qtyRef.current) qtyRef.current.focus();
        break;
      case 'qty':
        setActiveField('std');
        if (stdRef.current) stdRef.current.focus();
        break;
      case 'std':
        setActiveField('addProduct');
        if (addProductRef.current) addProductRef.current.focus();
        break;
      case 'addProduct':
        if (items.length > 0) {
          setActiveField('itemTable');
          setFocusedItemIndex(0);
        } else {
          setActiveField('loadingRate');
          if (loadingRateRef.current) loadingRateRef.current.focus();
        }
        break;
      case 'itemTable':
        if (focusedItemIndex < items.length - 1) {
          setFocusedItemIndex(focusedItemIndex + 1);
        } else {
          setActiveField('loadingRate');
          if (loadingRateRef.current) loadingRateRef.current.focus();
        }
        break;
      case 'loadingRate':
        setActiveField('deliveryButton');
        if (deliveryButtonRef.current) deliveryButtonRef.current.focus();
        break;
      case 'deliveryButton':
        setActiveField('previewButton');
        if (previewButtonRef.current) previewButtonRef.current.focus();
        break;
      case 'previewButton':
        setActiveField('printButton');
        if (printButtonRef.current) printButtonRef.current.focus();
        break;
      case 'printButton':
        // Loop back to top
        setActiveField('saleType');
        if (saleTypeRef.current) saleTypeRef.current.focus();
        break;
      default:
        break;
    }
  };

  const navigateUp = () => {
    switch (activeField) {
      case 'saleType':
        // Loop to bottom
        setActiveField('printButton');
        if (printButtonRef.current) printButtonRef.current.focus();
        break;
      case 'customerButton':
      case 'customerName':
        setActiveField('saleType');
        if (saleTypeRef.current) saleTypeRef.current.focus();
        break;
      case 'productButton':
        if (saleType === 'loan') {
          setActiveField('customerButton');
          if (customerButtonRef.current) customerButtonRef.current.focus();
        } else {
          setActiveField('customerName');
          if (customerNameRef.current) customerNameRef.current.focus();
        }
        break;
      case 'qty':
        setActiveField('productButton');
        if (productButtonRef.current) productButtonRef.current.focus();
        break;
      case 'std':
        setActiveField('qty');
        if (qtyRef.current) qtyRef.current.focus();
        break;
      case 'addProduct':
        setActiveField('std');
        if (stdRef.current) stdRef.current.focus();
        break;
      case 'itemTable':
        if (focusedItemIndex > 0) {
          setFocusedItemIndex(focusedItemIndex - 1);
        } else {
          setActiveField('addProduct');
          if (addProductRef.current) addProductRef.current.focus();
        }
        break;
      case 'loadingRate':
        if (items.length > 0) {
          setActiveField('itemTable');
          setFocusedItemIndex(items.length - 1);
        } else {
          setActiveField('addProduct');
          if (addProductRef.current) addProductRef.current.focus();
        }
        break;
      case 'deliveryButton':
        setActiveField('loadingRate');
        if (loadingRateRef.current) loadingRateRef.current.focus();
        break;
      case 'previewButton':
        setActiveField('deliveryButton');
        if (deliveryButtonRef.current) deliveryButtonRef.current.focus();
        break;
      case 'printButton':
        setActiveField('previewButton');
        if (previewButtonRef.current) previewButtonRef.current.focus();
        break;

      default:
        break;
    }
  };


  if (showCustomerModal) {
    return (<CustomerView
      onSelect={(customer) => {
        if (customer) {
          setCustomerId(customer._id);
          setCustomerName(customer.name);
          setCustomerBalance(customer.balance);
        }
        setShowCustomerModal(false);
        // Focus back on customer button after selection
        if (customerButtonRef.current) {
          customerButtonRef.current.focus();
        }
      }} />)
  }

  else if (showStockModal) {
    return (<StockView
      onSelect={(product) => {
        if (product) {
          setSelectedProduct(product);
        }
        setShowStockModal(false);
        // Focus back on product button after selection
        if (productButtonRef.current) {
          productButtonRef.current.focus();
        }
      }} />)
  }
  else {

    return (
      <div className="min-h-screen bg-gray-50 font-sans flex" onKeyDown={handleKeyDown} tabIndex={0}>
        <Head><title>Sales Entry</title></Head>

        {/* Sidebar */}
        <aside className="w-64 bg-gray-800 text-gray-100 p-5 space-y-6 sticky top-0 h-screen">
          <div className="flex items-center justify-between mb-8">
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              Sales System
            </h1>
          </div>

          <Link href={'/home'} className="flex items-center gap-2 text-gray-300 hover:text-white transition-colors p-2 rounded-lg hover:bg-gray-700">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M9.707 14.707a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 1.414L7.414 9H15a1 1 0 110 2H7.414l2.293 2.293a1 1 0 010 1.414z" clipRule="evenodd" />
            </svg>
            Dashboard
          </Link>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-6 max-w-7xl mx-auto">
          {/* Header */}
          <header className="bg-white shadow-sm rounded-xl p-6 mb-6 flex justify-between items-center border border-gray-200">
            <div>
              <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg text-blue-600">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
                  </svg>
                </div>
                <span>General Sales Invoice</span>
              </h1>
              <p className="text-sm text-gray-500 mt-1">Create and manage sales invoices</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <label htmlFor="invoice-date" className="text-sm font-medium text-gray-700">
                  Date:
                </label>
                <input
                  type="date"
                  id="invoice-date"
                  className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm font-bold"
                  defaultValue={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <span className="bg-blue-100 text-blue-800 px-4 py-2 rounded-full text-sm font-bold flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Invoice#: {invoiceNumber}
              </span>
            </div>
          </header>

          {/* Sale Type Section */}
          <section className="bg-white rounded-xl shadow-sm p-6 mb-6 border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
              </svg>
              Transaction Details
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label className="block mb-2 text-sm font-medium text-gray-700">Sale Type</label>
                <div className="relative">
                  <select
                    ref={saleTypeRef}
                    className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-blue-500 focus:border-blue-500 appearance-none bg-white"
                    value={saleType}
                    onChange={e => setSaleType(e.target.value)}
                    onFocus={() => setActiveField('saleType')}
                  >
                    <option value="cash">Cash Sale</option>
                    <option value="loan">Loan Sale</option>
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-700">
                    <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                      <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
                    </svg>
                  </div>
                </div>
              </div>

              {saleType === 'loan' ? (
                <div>
                  <label className="block mb-2 text-sm font-medium text-gray-700">Customer</label>
                  <button
                    ref={customerButtonRef}
                    onClick={() => { setShowCustomerModal(true); }}
                    onFocus={() => setActiveField('customerButton')}
                    className="w-full bg-blue-600 hover:bg-blue-700 focus:ring focus:ring-rose-400 text-white py-3 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors shadow-sm"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                    </svg>
                    Choose Customer
                  </button>
                  {customerName && (
                    <div className="mt-2 px-2 py-1.5 bg-gray-50 rounded-md text-sm">
                      <span className="font-medium text-gray-700">Selected:</span> {customerName}
                    </div>
                  )}
                </div>
              )
                :
                <div>
                  <label className="block mb-2 text-sm font-medium text-gray-700">Customer Name</label>
                  <input
                    ref={customerNameRef}
                    type="text"
                    value={customerName}
                    onChange={e => setCustomerName(e.target.value)}
                    onFocus={() => setActiveField('customerName')}
                    className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              }
            </div>
          </section>

          {/* Product Selection */}
          <section className="bg-white rounded-xl shadow-sm p-6 mb-6 border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
              Add Products
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div>
                <label className="block mb-2 text-sm font-medium text-gray-700">Product</label>
                <button
                  ref={productButtonRef}
                  onClick={() => setShowStockModal(true)}
                  onFocus={() => setActiveField('productButton')}
                  className="w-full bg-blue-600 hover:bg-blue-700 focus:ring focus:ring-rose-400 text-white py-3 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" />
                  </svg>
                  Choose Product
                </button>
                {selectedProduct && (
                  <div className="mt-2 px-2 py-1.5 bg-gray-50 rounded-md text-sm">
                    <span className="font-medium text-gray-700">Selected:</span> {selectedProduct.name} ({selectedProduct.gm}GM-{selectedProduct.type})
                  </div>
                )}
              </div>
              <div>
                <label className="block mb-2 text-sm font-medium text-gray-700">Quantity</label>
                <input
                  ref={qtyRef}
                  type="number"
                  value={qty}
                  onChange={e => setQty(e.target.value)}
                  onFocus={() => setActiveField('qty')}
                  className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-blue-500 focus:border-blue-500"
                  min="1"
                />
              </div>
              <div>
                <label className="block mb-2 text-sm font-medium text-gray-700">STD</label>
                <input
                  ref={stdRef}
                  type="number"
                  value={std}
                  onChange={e => setStd(e.target.value)}
                  onFocus={() => setActiveField('std')}
                  className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-blue-500 focus:border-blue-500"
                  min="1"
                />
              </div>
              <div>
                <button
                  ref={addProductRef}
                  onClick={handleAddProduct}
                  onFocus={() => setActiveField('addProduct')}
                  className="w-full bg-green-600 hover:bg-green-700 focus:ring focus:ring-rose-400 text-white py-3 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clipRule="evenodd" />
                  </svg>
                  Add Product
                </button>
              </div>
            </div>
          </section>

          {/* Items Table */}
          <section className="bg-white rounded-xl shadow-sm overflow-hidden mb-6 border border-gray-200" ref={itemTableRef}>
            <div className="p-4 border-b border-gray-200 bg-gray-50">
              <h2 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                Invoice Items
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Product</th>
                    <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Size</th>
                    <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">GSM</th>
                    <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Qty</th>
                    <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">STD</th>
                    <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Rate</th>
                    <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                    <th scope="col" className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {items.map((i, index) => (
                    <tr
                      key={i.id}
                      className={`hover:bg-gray-50 ${focusedItemIndex === index ? 'bg-blue-50' : ''}`}
                      onClick={() => setFocusedItemIndex(index)}
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{i.name}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500">{i.width}x{i.height}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500">{i.gm}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500">
                        <input
                          type="number"
                          value={i.qty}
                          min={0}
                          className={`w-16 text-center border ${focusedItemIndex === index ? 'border-blue-500' : 'border-gray-300'} rounded`}
                          onChange={(e) => editProduct(i.id, 'qty', e.target.value)}
                          onFocus={() => {
                            setActiveField('itemTable');
                            setFocusedItemIndex(index);
                          }}
                        />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500">
                        <input
                          type="number"
                          value={i.std}
                          min={0}
                          className={`w-16 text-center border ${focusedItemIndex === index ? 'border-blue-500' : 'border-gray-300'} rounded`}
                          onChange={(e) => editProduct(i.id, 'std', e.target.value)}
                          onFocus={() => {
                            setActiveField('itemTable');
                            setFocusedItemIndex(index);
                          }}
                        />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-center font-medium text-gray-900">
                        <input
                          type="number"
                          value={Math.ceil(i.rate)}
                          className={`w-[80px] text-center border ${focusedItemIndex === index ? 'border-blue-500' : 'border-gray-300'} rounded`}
                          onChange={(e) => editProduct(i.id, 'rate', e.target.value)}
                          onFocus={() => {
                            setActiveField('itemTable');
                            setFocusedItemIndex(index);
                          }}
                        />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-center font-medium text-gray-900">{i.amount.toFixed(2)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-center">
                        <button
                          onClick={() => handleDelete(i.id)}
                          className="text-red-600 hover:text-red-800 transition-colors flex items-center justify-center gap-1 mx-auto text-sm"
                          onFocus={() => {
                            setActiveField('itemTable');
                            setFocusedItemIndex(index);
                          }}
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-6 py-4 text-center text-sm text-gray-500">
                        No items added yet. Select products above to get started.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Loading Costs */}
          <section className="bg-white rounded-xl shadow-sm p-6 mb-6 grid grid-cols-1 md:grid-cols-3 gap-6 border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-800 col-span-full flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Additional Charges
            </h2>
            <div>
              <label className="block mb-2 text-sm font-medium text-gray-700">Loading PCS</label>
              <input
                type="text"
                disabled={true}
                className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-blue-500 focus:border-blue-500"
                value={loadingPcs}
              />
            </div>
            <div>
              <label className="block mb-2 text-sm font-medium text-gray-700">Loading Rate</label>
              <input
                ref={loadingRateRef}
                type="number"
                className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:ring-blue-500 focus:border-blue-500"
                value={loadingRate}
                onChange={e => setLoadingRate(e.target.value)}
                onFocus={() => setActiveField('loadingRate')}
              />
            </div>
            <div className="flex items-end justify-end">
              <div className="bg-gray-50 p-3 rounded-lg w-full">
                <div className="text-sm text-gray-500">Loading Cost</div>
                <div className="text-xl font-bold text-blue-600">Rs. {loadingCost.toLocaleString()}</div>
              </div>
            </div>
          </section>

          {/* Grand Total */}
          <section className="bg-blue-50 rounded-xl p-6 mb-6 border border-blue-200">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-lg font-medium text-gray-700">Invoice Summary</h3>
                <p className="text-sm text-gray-500">Review before finalizing</p>
              </div>
              <div className="text-right space-y-2">
                <div>
                  <div className="text-sm text-gray-500">Total Invoice</div>
                  <div className="text-3xl font-bold text-blue-700">Rs. {total}</div>
                </div>
                {saleType === 'loan' && (<>
                  <div>
                    <div className="text-sm text-green-700">Customer Previous Balance</div>
                    <div className="text-lg font-semibold text-green-700">Rs. {customerBalance}</div>
                  </div>
                  <div>
                    <div className="text-sm text-red-700">Customer New Balance</div>
                    <div className="text-lg font-semibold text-red-700">Rs. {!total ? 0 : (total + customerBalance)}</div>
                  </div>
                </>
                )}

              </div>
            </div>
          </section>

          {/* Action Buttons */}
          <div className="flex justify-end gap-4">
            <button
              ref={deliveryButtonRef}
              onClick={() => { setShowDelieveryModal(true); setTimeout(() => { handlePrint2(); }, 1000); }}
              onFocus={() => setActiveField('deliveryButton')}
              className="bg-blue-500 hover:bg-blue-600 focus:ring focus:ring-rose-400 text-white px-6 py-3 rounded-lg flex items-center gap-2 transition-colors shadow-sm"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path d="M10 12a2 2 0 100-4 2 2 0 000 4z" />
                <path fillRule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd" />
              </svg>
              Print Delivery
            </button>
            <button
              ref={previewButtonRef}
              onClick={() => handleGenerateInvoice('preview')}
              onFocus={() => setActiveField('previewButton')}
              className="bg-blue-500 hover:bg-blue-600 focus:ring focus:ring-rose-400 text-white px-6 py-3 rounded-lg flex items-center gap-2 transition-colors shadow-sm"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path d="M10 12a2 2 0 100-4 2 2 0 000 4z" />
                <path fillRule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd" />
              </svg>
              Preview Invoice
            </button>
            <button
              ref={printButtonRef}
              onClick={(e) => {
                e.preventDefault(); // stop Enter from double-firing
                handleGenerateInvoice('print');
              }}
              onFocus={() => setActiveField('printButton')}
              className="bg-blue-600 hover:bg-blue-700 focus:ring focus:ring-rose-400 text-white px-6 py-3 rounded-lg flex items-center gap-2 transition-colors shadow-sm"
              type="button" // prevents form submission if inside a form
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M5 4v3H4a2 2 0 00-2 2v3a2 2 0 002 2h1v2a2 2 0 002 2h6a2 2 0 002-2v-2h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a2 2 0 00-2-2H7a2 2 0 00-2 2zm8 0H7v3h6V4zm0 8H7v4h6v-4z"
                  clipRule="evenodd"
                />
              </svg>
              Generate & Print
            </button>

            {isInvoiceSaved && (
              <button
                onClick={resetForm}
                className="bg-gray-700 hover:bg-gray-800 text-white px-6 py-3 rounded-lg flex items-center gap-2 transition-colors shadow-sm"
                type="button"
              >
                Next Invoice
              </button>
            )}

          </div>
        </main>

        {showPrint && (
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
            close={() => setShowPrint(false)} />
        )}

        <div style={{ display: 'none' }}>
          <div ref={printRef}>
            <ViewPrint
              invoiceNumber={printData.invoiceNumber}
              customerName={printData.customerName}
              customerId={printData.customerId}
              saleType={printData.saleType}
              items={printData.items}
              loadingCost={printData.loadingCost}
              customerPrevBalance={printData.customerPrevBalance}
              customerNewBalance={printData.customerNewBalance}
              total={printData.total}
              date={printData.date}
            />
          </div>
        </div>

        {/* {showStockModal && (
          <StockView onSelect={async (product) => {
            if (product) {
              setSelectedProduct(product);
            }
            setShowStockModal(false);
            // Focus back on product button after selection
            if (productButtonRef.current) {
              productButtonRef.current.focus();
            }
          }} />
        )} */}
        {/* {showCustomerModal && (
        <CustomerView
          onSelect={(customer) => {
            if (customer) {
              setCustomerId(customer._id);
              setCustomerName(customer.name);
              setCustomerBalance(customer.balance);
            }
            setShowCustomerModal(false);
            // Focus back on customer button after selection
            if (customerButtonRef.current) {
              customerButtonRef.current.focus();
            }
          }}
        />
      )} */}

        {showDelieveryModal && (<DelieveryPrint items={items} customerName={customerName} saleType={saleType} date={date || new Date().toISOString()} close={() => setShowDelieveryModal(false)} />)}
        <div style={{ display: 'none' }}>
          <div ref={printRef2}>
            <DelieveryPrint items={items} customerName={customerName} saleType={saleType} date={date || new Date().toISOString()} close={() => setShowDelieveryModal(false)} />)
          </div>
        </div>
      </div>
    );
  }
}
