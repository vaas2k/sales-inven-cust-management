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
  const [errors, setErrors] = useState({});
  const [confirmModal, setConfirmModal] = useState(null);

  const fetchProducts = async () => {
    const stock = await window.ipc.invoke('get-stock-products');
    setProducts(stock);
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleAdd = async () => {
    try {
      const parsed = productSchema.parse({
        ...form,
        width: +form.width,
        height: +form.height,
        gm: +form.gm,
        qty: +form.qty,
        std: +form.std
      });

      await window.ipc.invoke('create-product', { ...parsed, initialQty: parsed.qty });
      setForm({ name: '', width: '', height: '', gm: '', company: '', type: 'paper', qty: '', std: '' });
      fetchProducts();
      setErrors({});
    } catch (err) {
      if (err instanceof z.ZodError) {
        const errs = {};
        err.errors.forEach(e => errs[e.path[0]] = e.message);
        setErrors(errs);
      }
    }
  };

  const confirmDelete = (id) => {
    setConfirmModal({ type: 'delete', id });
  };

  const confirmEdit = (id, qty, std) => {
    setConfirmModal({ type: 'edit', id, qty, std });
  };

  const performAction = async () => {
    if (!confirmModal) return;

    if (confirmModal.type === 'delete') {
      await window.ipc.invoke('delete-product', confirmModal.id);
    } else if (confirmModal.type === 'edit') {
      await window.ipc.invoke('edit-product', { id: confirmModal.id, qty: confirmModal.qty, std: confirmModal.std });
    }

    setConfirmModal(null);
    fetchProducts();
  };

  return (
   <div className="p-6 max-w-6xl mx-auto bg-white rounded-xl shadow-sm">
  <div className="mb-6">
    <Link href="/sales/sales" className="inline-flex items-center text-blue-600 hover:text-blue-800 transition-colors">
      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M9.707 14.707a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 1.414L7.414 9H15a1 1 0 110 2H7.414l2.293 2.293a1 1 0 010 1.414z" clipRule="evenodd" />
      </svg>
      Back to Sales
    </Link>
  </div>

  <h1 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
    </svg>
    Add New Product
  </h1>

  <div className="bg-gray-50 p-5 rounded-lg mb-8 border border-gray-200">
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      {['name', 'width', 'height', 'gm', 'company', 'qty', 'std'].map((field) => (
        <div key={field}>
          <label className="block text-sm font-medium text-gray-700 mb-1">{field.charAt(0).toUpperCase() + field.slice(1)}</label>
          <input
            type={['width', 'height', 'gm', 'qty', 'std'].includes(field) ? "number" : "text"}
            name={field}
            value={form[field]}
            onChange={handleChange}
            className="w-full border border-gray-300 rounded-md px-3 py-2 focus:ring-blue-500 focus:border-blue-500"
          />
          {errors[field] && <p className="mt-1 text-sm text-red-600">{errors[field]}</p>}
        </div>
      ))}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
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
    </div>

    <button 
      onClick={handleAdd} 
      className="mt-4 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md flex items-center gap-2 transition-colors"
    >
      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" clipRule="evenodd" />
      </svg>
      Add Product
    </button>
  </div>

  <div className="bg-white rounded-lg shadow overflow-hidden border border-gray-200">
    <div className="p-4 border-b border-gray-200">
      <h2 className="text-lg font-semibold text-gray-800 flex items-center gap-2">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        </svg>
        Product List
      </h2>
    </div>
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Item Name</th>
            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company</th>
            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Size</th>
            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">GM</th>
            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Qty</th>
            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">STD</th>
            <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {products.map(p => (
            <tr key={p.id} className="hover:bg-gray-50">
              <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{p.name}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{p.company}</td>
              <td className="px-6 py-4 whitespace-nowrap">
                <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${p.type === 'paper' ? 'bg-blue-100 text-blue-800' : 'bg-green-100 text-green-800'}`}>
                  {p.type}
                </span>
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{p.width}x{p.height}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{p.gm}</td>
              <td className="px-6 py-4 whitespace-nowrap">
                <input
                  type="number"
                  defaultValue={p.qty}
                  onBlur={(e) => confirmEdit(p._id, +e.target.value, p.std)}
                  className="border border-gray-300 rounded-md px-2 py-1 w-16 text-center focus:ring-blue-500 focus:border-blue-500"
                />
              </td>
              <td className="px-6 py-4 whitespace-nowrap">
                <input
                  type="number"
                  defaultValue={p.std}
                  onBlur={(e) => confirmEdit(p._id, p.qty, +e.target.value)}
                  className="border border-gray-300 rounded-md px-2 py-1 w-16 text-center focus:ring-blue-500 focus:border-blue-500"
                />
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                <button 
                  onClick={() => confirmDelete(p.id)} 
                  className="text-red-600 hover:text-red-900 transition-colors flex items-center gap-1"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  Delete
                </button>
              </td>
            </tr>
          ))}
          {products.length === 0 && (
            <tr>
              <td colSpan={8} className="px-6 py-4 text-center text-sm text-gray-500">
                No products found. Add your first product above.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </div>

  {confirmModal && (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="p-5 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-800">Confirm {confirmModal.type === 'delete' ? 'Deletion' : 'Edit'}</h3>
        </div>
        <div className="p-5">
          <p className="text-gray-600 mb-6">Are you sure you want to {confirmModal.type} this product?</p>
          <div className="flex justify-end gap-3">
            <button 
              onClick={() => setConfirmModal(null)} 
              className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button 
              onClick={performAction} 
              className={`px-4 py-2 rounded-md text-white ${confirmModal.type === 'delete' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'} transition-colors`}
            >
              Confirm {confirmModal.type === 'delete' ? 'Delete' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )}
</div>
  );
};

export default AddProduct;
