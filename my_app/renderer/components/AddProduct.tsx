import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { z } from 'zod';

const productSchema = z.object({
  name: z.string().min(1, 'Item Name is required'),
  width: z.number().positive(),
  height: z.number().positive(),
  gm: z.number().positive(),
  company: z.string().min(1, 'Company is required'),
  type: z.enum(['paper', 'board']),
  qty: z.number().int().nonnegative(),
  std: z.number().positive()
});

const AddProduct = () => {
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({
    name: '', width: '', height: '', gm: '', company: '', type: 'paper', qty: '', std: ''
  });
  const [errors, setErrors] = useState<any>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState('');

  const fetchProducts = async () => {
    const stock = await window.ipc.invoke('get-stock-products');
    setProducts(stock);
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    // Clear error when user starts typing
    if (errors[e.target.name]) {
      setErrors({ ...errors, [e.target.name]: '' });
    }
  };

  const handleAdd = async () => {
    setIsSubmitting(true);
    try {
      const parsed = productSchema.parse({
        ...form,
        width: +form.width,
        height: +form.height,
        gm: +form.gm,
        qty: +form.qty,
        std: +form.std
      });

      // Keep the original quantity so Item Activity can show this as the
      // product's opening-stock transaction even after stock later changes.
      await window.ipc.invoke('create-product', { ...parsed, initialQty: parsed.qty });
      await window.ipc.invoke('show-notification', {
        title: 'Success',
        body: 'Product added successfully!'
      });
      setForm({ name: '', width: '', height: '', gm: '', company: '', type: 'paper', qty: '', std: '' });
      // fetchProducts();
      setErrors({});

    } catch (err) {
      if (err instanceof z.ZodError) {
        const errs = {};
        err.errors.forEach(e => errs[e.path[0]] = e.message);
        setErrors(errs);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-6">
      <div className="bg-white rounded-xl shadow-md overflow-hidden border border-gray-200">
        {/* Header Section */}
        <div className="bg-gradient-to-r from-blue-50 to-blue-100 px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-blue-100 text-blue-600">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-gray-800">Add New Product</h1>
            </div>
            <Link href="/inventory" className="text-sm text-blue-600 hover:text-blue-800 flex items-center">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M9.707 14.707a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 1.414L7.414 9H15a1 1 0 110 2H7.414l2.293 2.293a1 1 0 010 1.414z" clipRule="evenodd" />
              </svg>
              {/* View Inventory */}
            </Link>
          </div>
          <p className="mt-1 text-sm text-gray-600">Fill in the product details below to add to inventory</p>
        </div>

        {/* Form Section */}
        <div className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left Column */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Item Name *</label>
                <input
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  className={`w-full border ${errors.name ? 'border-red-300' : 'border-gray-300'} rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500`}
                  placeholder="e.g., 15x22 FAUJI 300GM-CO"
                />
                {errors.name && <p className="mt-1 text-sm text-red-600">{errors.name}</p>}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Width *</label>
                  <input
                    type="number"
                    name="width"
                    value={form.width}
                    onChange={handleChange}
                    className={`w-full border ${errors.width ? 'border-red-300' : 'border-gray-300'} rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500`}
                    placeholder="e.g., 15"
                  />
                  {errors.width && <p className="mt-1 text-sm text-red-600">{errors.width}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Length *</label>
                  <input
                    type="number"
                    name="height"
                    value={form.height}
                    onChange={handleChange}
                    className={`w-full border ${errors.height ? 'border-red-300' : 'border-gray-300'} rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500`}
                    placeholder="e.g., 22"
                  />
                  {errors.height && <p className="mt-1 text-sm text-red-600">{errors.height}</p>}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">GSM *</label>
                <input
                  type="number"
                  name="gm"
                  value={form.gm}
                  onChange={handleChange}
                  className={`w-full border ${errors.gm ? 'border-red-300' : 'border-gray-300'} rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500`}
                  placeholder="e.g., 300"
                />
                {errors.gm && <p className="mt-1 text-sm text-red-600">{errors.gm}</p>}
              </div>
            </div>

            {/* Right Column */}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Company *</label>
                <input
                  type="text"
                  name="company"
                  value={form.company}
                  onChange={handleChange}
                  className={`w-full border ${errors.company ? 'border-red-300' : 'border-gray-300'} rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500`}
                  placeholder="e.g., HORIZON BOARD MILLS"
                />
                {errors.company && <p className="mt-1 text-sm text-red-600">{errors.company}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Type *</label>
                <select
                  name="type"
                  value={form.type}
                  onChange={handleChange}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="paper">Paper</option>
                  <option value="board">Board</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Quantity *</label>
                  <input
                    type="number"
                    name="qty"
                    value={form.qty}
                    onChange={handleChange}
                    className={`w-full border ${errors.qty ? 'border-red-300' : 'border-gray-300'} rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500`}
                    placeholder="e.g., 100"
                  />
                  {errors.qty && <p className="mt-1 text-sm text-red-600">{errors.qty}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">STD *</label>
                  <input
                    type="number"
                    name="std"
                    value={form.std}
                    onChange={handleChange}
                    className={`w-full border ${errors.std ? 'border-red-300' : 'border-gray-300'} rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500`}
                    placeholder="e.g., 300"
                  />
                  {errors.std && <p className="mt-1 text-sm text-red-600">{errors.std}</p>}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 flex justify-end">
            <button
              onClick={handleAdd}
              disabled={isSubmitting}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors disabled:opacity-75"
            >
              {isSubmitting ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Adding...
                </>
              ) : (
                <>
                  <svg xmlns="http://www.w3.org/2000/svg" className="-ml-1 mr-2 h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clipRule="evenodd" />
                  </svg>
                  Add Product
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AddProduct;
