import React from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';

const PrintableInvoice = () => {
  const router = useRouter();
  const [invoiceData, setInvoiceData] = React.useState(null);

  React.useEffect(() => {
    //@ts-ignore
    const payload = window.localStorage.getItem('invoice-payload');
    if (payload) {
      setInvoiceData(JSON.parse(payload));
    }
  }, []);

  if (!invoiceData) return null;

  const {
    invoiceNumber,
    customerId,
    customerName,
    saleType,
    items,
    loadingCost,
    total,
    date,
  } = invoiceData;

  return (
    <div className="max-w-3xl mx-auto p-8 bg-white text-gray-800 font-sans shadow-lg rounded-lg">
  {/* Header with back button */}
  <div className="mb-6">
    <Link 
      href="/sales/sales" 
      className="inline-flex items-center text-blue-600 hover:text-blue-800 transition-colors"
    >
      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
      </svg>
      Go Back
    </Link>
  </div>

  {/* Invoice header */}
  <div className="flex justify-between items-start mb-6 pb-4 border-b border-gray-200">
    <div>
      <h1 className="text-2xl font-bold text-gray-900">CASH SALE INVOICE</h1>
      <p className="text-gray-600 mt-1">SALE MAN: <span className="font-medium">SELF</span></p>
    </div>
    <div className="text-right">
      <p className="mb-1"><span className="font-semibold">Bill #</span>: {invoiceNumber}</p>
      <p className="mb-1"><span className="font-semibold">Customer #</span>: {saleType === 'loan' ? `${customerId} - ${customerName}` : 'CASH SALE'}</p>
      <p><span className="font-semibold">Date</span>: {new Date(date).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}</p>
    </div>
  </div>

  {/* Items table */}
  <div className="overflow-x-auto">
    <table className="w-full border-collapse">
      <thead>
        <tr className="bg-gray-100 text-gray-700">
          <th className="border border-gray-300 px-4 py-2 text-left">PRODUCT NAME</th>
          <th className="border border-gray-300 px-4 py-2">RATE</th>
          <th className="border border-gray-300 px-4 py-2">QTY</th>
          <th className="border border-gray-300 px-4 py-2">TOTAL</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item, idx) => (
          <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
            <td className="border border-gray-200 px-4 py-2 text-left">
              {`${item.width}x${item.height} ${item.name} ${item.gm}GM-${item.type.toUpperCase().slice(0, 2)}`}
            </td>
            <td className="border border-gray-200 px-4 py-2 text-center">{(item.rate / item.qty).toFixed(0)}</td>
            <td className="border border-gray-200 px-4 py-2 text-center">{item.qty}</td>
            <td className="border border-gray-200 px-4 py-2 text-center font-medium">{item.amount.toFixed(0)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>

  {/* Totals section */}
  <div className="mt-8 text-right space-y-2">
    <div className="flex justify-end">
      <div className="w-64 space-y-2">
        <div className="flex justify-between">
          <span>Total Items:</span>
          <span className="font-medium">{items.length}</span>
        </div>
        <div className="flex justify-between">
          <span>Subtotal:</span>
          <span className="font-medium">{(total - loadingCost).toFixed(0)}</span>
        </div>
        <div className="flex justify-between">
          <span>Loading Charges:</span>
          <span className="font-medium">{loadingCost.toFixed(0)}</span>
        </div>
        <div className="border-t border-gray-300 pt-2 mt-2">
          <div className="flex justify-between text-lg">
            <span className="font-bold">NET TOTAL:</span>
            <span className="font-bold text-blue-700">{total.toFixed(0)}</span>
          </div>
        </div>
      </div>
    </div>
  </div>

  {/* Footer */}
  <div className="mt-12 pt-4 border-t border-gray-200 text-center text-sm text-gray-500">
    <p>Thank you for your business!</p>
    <p className="mt-1">For any inquiries, please contact us at support@example.com</p>
  </div>
</div>
  );
};

export default PrintableInvoice;
