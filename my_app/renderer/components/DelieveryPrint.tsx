import React from 'react';

const DelieveryPrint = ({
  items,
  date,
  customerName,
  saleType,
  close
}: any) => {

  const formattedDate = new Date(date).toLocaleDateString();

  return (
    <>
      <style>
        {`
          @media print {
            body * {
              visibility: hidden;
            }
            #print-area, #print-area * {
              visibility: visible;
            }
            #print-area {
              position: absolute;
              top: 0;
              left: 0;
              width: 210mm;
              padding: 10mm;
              background: white;
              box-sizing: border-box;
              overflow: visible !important;
            }

            @page {
              size: A4 portrait;
              margin: 0;
            }

            table, tr, td, th {
              page-break-inside: avoid !important;
            }

            .no-print {
              display: none !important;
            }

            html, body {
              margin: 0;
              padding: 0;
            }
          }
        `}
      </style>

      <div className="fixed inset-0 z-50 bg-black bg-opacity-50 flex justify-center items-start px-4 pt-0 print:p-0">
        <div
          id="print-area"
          className="relative w-[148mm] bg-white text-gray-800 font-sans rounded-lg p-6"
        >
          {/* Close Button (hide on print) */}
          <button
            onClick={close}
            className="absolute top-4 right-4 text-gray-600 hover:text-red-600 transition-colors no-print"
          >
            ✕
          </button>

          {/* Header */}
          <div className="mb-4 pb-2 border-b border-gray-200">
            <h2 className="text-lg font-bold text-gray-900 mb-1">Delivery Order</h2>
            <p className="text-sm text-gray-700">Date: {formattedDate}</p>
            <p className="text-sm text-gray-700">Sale Type : {saleType == 'loan' ? 'Credit' : 'Cash'}</p>
            <p className="text-sm text-gray-700 font-semibold">Customer : {customerName}</p>
          </div>

          {/* Items Table */}
          <table className="w-full text-xs border-collapse mb-6">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-gray-300 px-2 py-1 text-left">PRODUCT NAME</th>
                <th className="border border-gray-300 px-2 py-1">QTY</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={idx} className={idx % 2 === 0 ? '' : 'bg-gray-50'}>
                  <td className="border border-gray-200 px-2 py-1">{item.name}</td>
                  <td className="border border-gray-200 px-2 py-1 text-center">{item.qty}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Signature Line */}
          <div className="mt-12">
            <p className="text-sm">Signature: ____________________________</p>
          </div>
        </div>
      </div>
    </>
  );
};

export default DelieveryPrint;
