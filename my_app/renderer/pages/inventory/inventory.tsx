// app/inventory/page.tsx
'use client';
import { useState } from 'react';
import Link from 'next/link';
import AddProduct from '../../components/AddProduct';
import ViewStock from '../../components/ViewStock';
import PurchaseLedger from '../../components/PurchaseLedger';
import ItemActivity from '../../components/ItemActivity';
import Suppliers from '../../components/Suppliers';
import Purchaser from '../../components/Purchaser';

const Inventory = () => {
  const [activeTab, setActiveTab] = useState('view');


  const compToRender = () => {
    switch(activeTab) {
      case 'add':
        return <AddProduct />;
      case 'view':
        return <ViewStock />;
      case 'ledger':
        return <Purchaser />;
      case 'item-activity':
        return <ItemActivity />;
      case 'suppliers' : 
        return <Suppliers />
      default:
        return null;
    }
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Sidebar */}
      <div className="w-64 bg-gray-800 text-white p-4 flex flex-col">
        <div className="mb-8">
          <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
            Inventory
          </h2>
        </div>
        
        <nav className="space-y-1 flex-1">
          <Link
            href="/home"
            className="w-full flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md text-gray-300 hover:bg-gray-700 hover:text-white"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M9.707 14.707a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 1.414L7.414 9H15a1 1 0 110 2H7.414l2.293 2.293a1 1 0 010 1.414z" clipRule="evenodd" />
            </svg>
            Go Back
          </Link>
          <button
            onClick={() => setActiveTab('view')}
            className={`w-full flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md ${activeTab === 'view' ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
            </svg>
            View Stock
          </button>
          
          <button
            onClick={() => setActiveTab('add')}
            className={`w-full flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md ${activeTab === 'add' ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" />
            </svg>
            Add Product
          </button>
          <button
            onClick={() => setActiveTab('ledger')}
            className={`w-full flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md ${activeTab === 'ledger' ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" />
            </svg>
            Purchaser Ledger
          </button>

          <button
            onClick={() => setActiveTab('item-activity')}
            className={`w-full flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md ${activeTab === 'item-activity' ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" />
            </svg>
            Item Activity
          </button>
          <button
            onClick={() => setActiveTab('suppliers')}
            className={`w-full flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md ${activeTab === 'suppliers' ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z" clipRule="evenodd" />
            </svg>
            Suppliers
          </button>
          
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-6">
        {compToRender()}
      </div>
    </div>
  );
};

export default Inventory;