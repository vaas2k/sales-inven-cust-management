import React, { useState, useEffect } from 'react';

interface PurchaseItem {
  name: string;
  width: number;
  height: number;
  gm: number;
  company: string;
  type: 'paper' | 'board';
  quantity: number;
  rate: number;
  amount: number;
  isNewProduct?: boolean;
}

interface Supplier {
  _id?: string;
  name: string;
  company?: string;
  contact?: string;
  balance: number;
}

interface LedgerEntry {
  _id?: string;
  supplierId?: string;
  supplierName: string;
  supplierCompany?: string;
  contact?: string;
  date: string;
  invoiceNo: string;
  description: string;
  items: PurchaseItem[];
  debit: number;
  credit: number;
  balance: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const PurchaseLedger = () => {
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState<Omit<LedgerEntry, '_id' | 'createdAt' | 'updatedAt'>>({
    supplierName: '',
    supplierCompany: '',
    contact: '',
    date: new Date().toISOString().split('T')[0],
    invoiceNo: '',
    description: '',
    items: [],
    debit: 0,
    credit: 0,
    balance: 0,
  });
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(true); // Changed to true by default
  const [productErrors, setProductErrors] = useState<any>({});

  const fetchSuppliers = async () => {
    try {
      const suppliersList: Supplier[] = await window.ipc.invoke('get-all-suppliers');
      setSuppliers(suppliersList);
    } catch (err) {
      setError('Failed to fetch suppliers');
      console.error(err);
    }
  };

  useEffect(() => {
    const fetchInvoiceNumber = async () => {
      try {
        const nextNumber = await window.ipc.invoke('get-next-ledger-invoice-number');
        setFormData(prev => ({ ...prev, invoiceNo: nextNumber.toString() }));
      } catch (error) {
        console.error("Failed to fetch invoice number:", error);
        setFormData(prev => ({ ...prev, invoiceNo: Math.floor(Math.random() * 9000 + 1000).toString() }));
      }
    };

    fetchSuppliers();
    fetchInvoiceNumber();
    fetchLedgerEntries();
  }, []);

  const fetchLedgerEntries = async () => {
    setLoading(true);
    try {
      const entries: LedgerEntry[] = await window.ipc.invoke('get-all-ledger-entries');
      setLedgerEntries(entries);
    } catch (err) {
      setError('Failed to fetch ledger entries');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'debit' || name === 'credit' ?
        (value === '' ? '' : parseFloat(value) || 0) :
        value
    }));
  };

  const handleProductChange = (index: number, field: keyof PurchaseItem, value: string | number) => {
    const newItems = [...formData.items];
    
    // Handle empty string case for numeric fields
    const processedValue = (field === 'quantity' || field === 'rate' || field === 'width' ||
      field === 'height' || field === 'gm')
      ? (value === '' ? '' : parseFloat(value as string) || 0)
      : value;

    newItems[index] = {
      ...newItems[index],
      [field]: processedValue
    };

    // Calculate amount if quantity or rate changes
    if (field === 'quantity' || field === 'rate') {
      const quantity = typeof newItems[index].quantity === 'number' ? newItems[index].quantity : 0;
      const rate = typeof newItems[index].rate === 'number' ? newItems[index].rate : 0;
      newItems[index].amount = quantity * rate;
    }

    setFormData(prev => ({
      ...prev,
      items: newItems,
      debit: newItems.reduce((sum, item) => sum + (item.amount || 0), 0)
    }));
  };

  const addNewItem = () => {
    setFormData(prev => ({
      ...prev,
      items: [...prev.items, {
        name: '',
        quantity: 1,
        rate: 0,
        amount: 0,
        width: 0,
        height: 0,
        gm: 0,
        company: '',
        type: 'paper'
      }]
    }));
  };

  const removeItem = (index: number) => {
    const newItems = [...formData.items];
    newItems.splice(index, 1);
    setFormData(prev => ({
      ...prev,
      items: newItems,
      debit: newItems.reduce((sum, item) => sum + item.amount, 0)
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // First save any new products to the products collection
      const newProducts = formData.items.filter(item => item.isNewProduct);
      
      if (newProducts.length > 0) {
        await Promise.all(newProducts.map(async (product) => {
          const productData = {
            name: product.name,
            width: product.width,
            height: product.height,
            gm: product.gm,
            company: product.company,
            type: product.type,
            qty: product.quantity,
            std: product.rate
          };
          await window.ipc.invoke('create-product', productData);
        }));
      }

      // Calculate new balance
      const newBalance = formData.debit - formData.credit;
      const data = {
        ...formData,
        balance: newBalance,
        items: formData.items.map(item => {
          const { isNewProduct, ...rest } = item;
          return rest;
        })
      };

      // Save the ledger entry
      let savedEntry;
      if (isEditing && currentId) {
        savedEntry = await window.ipc.invoke('update-ledger-entry', { ...data, _id: currentId });
      } else {
        savedEntry = await window.ipc.invoke('add-ledger-entry', data);
      }

      // Update supplier balance if a supplier is selected
      if (formData.supplierId) {
        await window.ipc.invoke('update-supplier-balance', {
          supplierId: formData.supplierId,
          amount: newBalance - (formData.balance || 0)
        });
        fetchSuppliers(); // Refresh suppliers list
      }

      resetForm();
      fetchLedgerEntries();
    } catch (err) {
      setError('Failed to save ledger entry');
      console.error(err);
    }
  };

  const handleEdit = (entry: LedgerEntry) => {
    setFormData({
      supplierName: entry.supplierName,
      supplierCompany: entry.supplierCompany || '',
      contact: entry.contact || '',
      date: entry.date,
      invoiceNo: entry.invoiceNo,
      description: entry.description,
      items: entry.items,
      debit: entry.debit,
      credit: entry.credit,
      balance: entry.debit - entry.credit
    });
    setCurrentId(entry._id || null);
    setIsEditing(true);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    const confirm = await window.ipc.invoke('confirm-dialog', {
      message: 'Are you sure you want to delete this ledger entry?'
    });
    if (confirm) {
      try {
        await window.ipc.invoke('delete-ledger-entry', id);
        fetchLedgerEntries();
      } catch (err) {
        setError('Failed to delete ledger entry');
        console.error(err);
      }
    }
  };

  const resetForm = () => {
    setFormData({
      supplierName: '',
      supplierCompany: '',
      contact: '',
      date: new Date().toISOString().split('T')[0],
      invoiceNo: '',
      description: '',
      items: [],
      debit: 0,
      credit: 0,
      balance: 0
    });
    setIsEditing(false);
    setCurrentId(null);
  };

  const exportToCSV = async () => {
    try {
      const headers = ['Date', 'Invoice No', 'Purchaser Name', 'Contact', 'Items', 'Debit', 'Credit', 'Balance'];

      const rows = ledgerEntries.map(entry => [
        new Date(entry.date).toLocaleDateString('en-IN'),
        entry.invoiceNo,
        entry.supplierName,
        entry.contact || '',
        entry.items.map(item => `${item.name} (${item.quantity} x ${item.rate})`).join('; '),
        entry.debit.toFixed(2),
        entry.credit.toFixed(2),
        entry.balance.toFixed(2)
      ]);

      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.join(','))
      ].join('\n');

      const filename = `purchase_ledger_${new Date().toISOString().split('T')[0]}.csv`;
      await window.ipc.invoke('export-ledger-entries', { filename, data: csvContent });

      await window.ipc.invoke('show-notification', {
        title: 'Success',
        body: 'Export successful!'
      });
    } catch (err) {
      setError('Failed to export ledger entries');
      console.error(err);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      {/* Header Section */}
      <div className="p-6 border-b border-gray-200">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              Purchase Ledger
            </h2>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => {
                setShowForm(!showForm);
                resetForm();
              }}
              className="bg-blue-50 hover:bg-blue-100 text-blue-600 px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              {showForm ? 'Hide Form' : 'New Entry'}
            </button>
            <button
              onClick={exportToCSV}
              className="bg-gray-50 hover:bg-gray-100 text-gray-600 px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Export
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex flex-col">
        {/* Form Section - Always visible but can be toggled */}
        {showForm && (
          <div className="p-6 border-b border-gray-200 bg-gray-50">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                  <input
                    type="date"
                    name="date"
                    value={formData.date}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Invoice No.</label>
                  <input
                    type="text"
                    name="invoiceNo"
                    value={formData.invoiceNo}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                    disabled
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Supplier</label>
                  <select
                    value={selectedSupplier?._id || ''}
                    onChange={(e) => {
                      const supplier = suppliers.find(s => s._id === e.target.value);
                      setSelectedSupplier(supplier || null);
                      setFormData(prev => ({
                        ...prev,
                        supplierId: supplier?._id || '',
                        supplierName: supplier?.name || '',
                        supplierCompany: supplier?.company || '',
                        contact: supplier?.contact || ''
                      }));
                    }}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                    required
                  >
                    <option value="">Select Supplier</option>
                    {suppliers.map(supplier => (
                      <option key={supplier._id} value={supplier._id}>
                        {supplier.name} {supplier.company && `(${supplier.company})`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Contact</label>
                  <input
                    type="text"
                    name="contact"
                    value={formData.contact}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Items Section */}
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Items</label>
                  <button
                    type="button"
                    onClick={addNewItem}
                    className="text-blue-600 text-sm font-medium hover:text-blue-800 flex items-center gap-1"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    Add Item
                  </button>
                </div>

                {formData.items.length === 0 ? (
                  <div className="text-center py-4 text-gray-500">
                    No items added yet. Click "Add Item" to start.
                  </div>
                ) : (
                  formData.items.map((item, index) => (
                    <div key={index} className="grid grid-cols-12 gap-2 items-end border border-gray-200 rounded-md p-3 bg-white">
                      <div className="col-span-4">
                        <label className="block text-xs font-medium text-gray-500 mb-1">Item Name</label>
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => handleProductChange(index, 'name', e.target.value)}
                          className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                          required
                        />
                      </div>
                      <div className="col-span-1">
                        <label className="block text-xs font-medium text-gray-500 mb-1">Width</label>
                        <input
                          type="number"
                          value={item.width === 0 ? '' : item.width}
                          onChange={(e) => handleProductChange(index, 'width', e.target.value)}
                          className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>
                      <div className="col-span-1">
                        <label className="block text-xs font-medium text-gray-500 mb-1">Height</label>
                        <input
                          type="number"
                          value={item.height === 0 ? '' : item.height}
                          onChange={(e) => handleProductChange(index, 'height', e.target.value)}
                          className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>
                      <div className="col-span-1">
                        <label className="block text-xs font-medium text-gray-500 mb-1">GSM</label>
                        <input
                          type="number"
                          value={item.gm === 0 ? '' : item.gm}
                          onChange={(e) => handleProductChange(index, 'gm', e.target.value)}
                          className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                      </div>
                      <div className="col-span-1">
                        <label className="block text-xs font-medium text-gray-500 mb-1">Qty</label>
                        <input
                          type="number"
                          value={item.quantity === 0 ? '' : item.quantity}
                          onChange={(e) => handleProductChange(index, 'quantity', e.target.value)}
                          className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                          required
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-xs font-medium text-gray-500 mb-1">Rate (Rs.)</label>
                        <input
                          type="number"
                          value={item.rate === 0 ? '' : item.rate}
                          onChange={(e) => handleProductChange(index, 'rate', e.target.value)}
                          min="0"
                          step="0.01"
                          className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                          required
                        />
                      </div>
                      <div className="col-span-1">
                        <label className="block text-xs font-medium text-gray-500 mb-1">Amount</label>
                        <input
                          type="number"
                          value={item.amount === 0 ? '' : item.amount}
                          disabled
                          className="w-full border border-gray-300 rounded-md px-3 py-2 bg-gray-100"
                        />
                      </div>
                      <div className="col-span-1">
                        <button
                          type="button"
                          onClick={() => removeItem(index)}
                          className="w-full py-2 rounded-md text-red-600 hover:bg-red-50"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Total Amount (Rs.)</label>
                  <input
                    type="number"
                    name="debit"
                    value={formData.debit === 0 ? '' : formData.debit}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Payment Received (Rs.)</label>
                  <input
                    type="number"
                    name="credit"
                    value={formData.credit === 0 ? '' : formData.credit}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Balance (Rs.)</label>
                  <input
                    type="number"
                    name="balance"
                    value={formData.balance === 0 ? '' : formData.balance}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
                >
                  {isEditing ? 'Update Entry' : 'Add Entry'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Transactions Section */}
        <div className="p-6">
          <div className="mb-4 flex justify-between items-center">
            <h3 className="text-lg font-medium text-gray-900">Recent Transactions</h3>
            <div className="text-sm text-gray-500">
              Total: {ledgerEntries.length} entries
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invoice No.</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Supplier</th>
                  <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                  <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Payment</th>
                  <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Balance</th>
                  <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {ledgerEntries && ledgerEntries.length > 0 ? (
                  ledgerEntries.map((entry) => (
                    <tr key={entry._id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {new Date(entry.date).toLocaleDateString('en-IN')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {entry.invoiceNo}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500">
                        <div className="font-medium">{entry.supplierName}</div>
                        {entry.supplierCompany && <div className="text-xs">{entry.supplierCompany}</div>}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-medium text-gray-900">
                        {entry.debit > 0 ? `Rs. ${entry.debit.toLocaleString('en-IN')}` : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-medium text-gray-900">
                        {entry.credit > 0 ? `Rs. ${entry.credit.toLocaleString('en-IN')}` : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-medium text-gray-900">
                        Rs. {entry.balance.toLocaleString('en-IN')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                        <button
                          onClick={() => handleEdit(entry)}
                          className="text-blue-600 hover:text-blue-900 px-2 py-1 rounded hover:bg-blue-50 transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => entry._id && handleDelete(entry._id)}
                          className="text-red-600 hover:text-red-900 px-2 py-1 rounded hover:bg-red-50 transition-colors"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="px-6 py-4 text-center text-sm text-gray-500">
                      No ledger entries found. Add your first entry.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Summary Section */}
        <div className="p-6 border-t border-gray-200 bg-gray-50">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
              <h3 className="text-sm font-medium text-gray-500 mb-1">Total Purchases</h3>
              <p className="text-xl font-semibold text-gray-800">
                Rs. {ledgerEntries.reduce((sum, entry) => sum + entry.debit, 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
              <h3 className="text-sm font-medium text-gray-500 mb-1">Total Payments</h3>
              <p className="text-xl font-semibold text-gray-800">
                Rs. {ledgerEntries.reduce((sum, entry) => sum + entry.credit, 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
              <h3 className="text-sm font-medium text-gray-500 mb-1">Outstanding Balance</h3>
              <p className="text-xl font-semibold text-gray-800">
                Rs. {ledgerEntries.reduce((sum, entry) => sum + entry.balance, 0).toLocaleString('en-IN') || '0'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PurchaseLedger;