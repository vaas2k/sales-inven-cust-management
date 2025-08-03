import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import CustomerSidebar from '../components/CustomerSidebar';
import AddCustomerForm from '../components/CustomerForm';
import CustomerDirectory from '../components/CustomerDirectory';
import CustomerStatements from '../components/Invoices';
import CustomerReceiveCash from '../components/CustomerReceiveCash';
import CustomerSales from '../components/CustomerSales';
import Statements from '../components/Statments';

interface CustomerForm {
  name: string;
  balance: number;
  address: string;
  area: string;
  phone: string;
  email: string;
  nic: string;
}

interface Customer {
  name?: string;
  nic?: string;
  phone?: string;
  email?: string;
  balance?: number;
  area?: string;
}

const CustomerManagement = () => {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('add');
  const [form, setForm] = useState<CustomerForm>({
    name: '',
    balance: 0 ,
    address: '',
    area: '',
    phone: '',
    email: '',
    nic: ''
  });
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      //@ts-ignore
      const data = {
        ...form,
        //@ts-ignore
        balance : form.balance ? parseInt(form.balance) : 0
      }
      await window.ipc.invoke('add-customer', data);
      await window.ipc.invoke('show-notification', {
        title: 'Success',
        body: 'Customer added successfully!'
      })
      setForm({ name: '', balance: null, address: '', area: '', phone: '', email: '', nic: '' });
      fetchCustomers();
    } catch (err) {
      alert('Failed to add customer');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchCustomers = async () => {
    try {
      //@ts-ignore
      const data = await window.ipc.invoke('get-customers');
      setCustomers(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (activeTab === 'view') {
      fetchCustomers();
    }
  }, [activeTab]);


  const renderComp = () => {
    switch (activeTab) {
      case 'add':
        return <AddCustomerForm form={form} isLoading={isLoading} handleChange={handleChange} handleSubmit={handleSubmit} />;
      case 'view':
        return <CustomerDirectory customers={customers} searchTerm={searchTerm} setSearchTerm={setSearchTerm} fetchCustomers={fetchCustomers} />;
      case 'recieve-cash' : 
        return <CustomerReceiveCash /> 
      case 'customer-sales' :
        return <CustomerSales />  
        case 'customer-statments' :
        return <Statements />   
      default:
        return null;
    }
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      <CustomerSidebar activeTab={activeTab} setActiveTab={setActiveTab} />
      
      <div className="flex-1 p-6">
       {renderComp()}
      </div>
    </div>
  );
};

export default CustomerManagement;