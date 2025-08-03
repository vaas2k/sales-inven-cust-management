import React, { useEffect, useState, useRef } from 'react';

const CustomerView = ({ onSelect }) => {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const searchInputRef = useRef(null);
  const tableRef = useRef(null);

  useEffect(() => {
    window.ipc.invoke('get-customers').then(data => {
      setCustomers(data);
    });
  }, []);

  useEffect(() => {
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, []);

  const filtered = customers.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.nic?.toLowerCase().includes(search.toLowerCase())
  );

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      onSelect(null);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => {
        const newIndex = prev < filtered.length - 1 ? prev + 1 : prev;
        return newIndex;
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => prev > 0 ? prev - 1 : 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered.length > 0 && selectedIndex >= 0 && selectedIndex < filtered.length) {
        onSelect(filtered[selectedIndex]);
      }
    }
  };

  useEffect(() => {
    if (tableRef.current && selectedIndex >= 0 && selectedIndex < filtered.length) {
      const rows = tableRef.current.querySelectorAll('tr');
      if (rows[selectedIndex]) {
        rows[selectedIndex].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, [selectedIndex, filtered]);

  return (
    <div 
      className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      <div className="bg-white w-full max-w-5xl rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b">
          <h2 className="text-2xl font-semibold text-gray-800">Select Customer</h2>
          <button 
            onClick={() => onSelect(null)} 
            className="text-gray-500 hover:text-gray-700"
            tabIndex={-1}
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5">
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search by name or NIC... (Use ↑↓ arrows to navigate, Enter to select, Esc to close)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="block w-full mb-4 px-4 py-2 border border-gray-300 rounded-lg bg-gray-50 focus:ring-blue-500 focus:border-blue-500"
          />

          <div className="overflow-hidden rounded-lg border border-gray-200 max-h-96 overflow-y-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">NIC</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Area</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Balance</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Phone</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Contact</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Action</th>
                </tr>
              </thead>
              <tbody ref={tableRef} className="bg-white divide-y divide-gray-200">
                {filtered.map((c, index) => (
                  <tr 
                    key={c.id} 
                    className={`transition cursor-pointer ${
                      index === selectedIndex 
                        ? 'bg-blue-50 border-l-4 border-blue-500' 
                        : 'hover:bg-gray-50'
                    }`}
                    onClick={() => onSelect(c)}
                  >
                    <td className="px-4 py-2 font-medium">{c.name}</td>
                    <td className="px-4 py-2">{c.nic}</td>
                    <td className="px-4 py-2">{c.area}</td>
                    <td className="px-4 py-2">Rs. {Number(c.balance).toLocaleString()}</td>
                    <td className="px-4 py-2">{c.phone}</td>
                    <td className="px-4 py-2">{c.contact}</td>
                    <td className="px-4 py-2 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(c);
                        }}
                        className="text-blue-600 hover:text-blue-800 font-medium"
                        tabIndex={-1}
                      >
                        Select
                      </button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-6 text-gray-500">
                      No customers found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerView;