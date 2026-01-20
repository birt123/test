
import React, { useState, useEffect } from 'react';
import { BookOpen, RotateCcw, Info, LayoutDashboard, History, ShieldCheck, Loader2, RefreshCw, AlertTriangle } from 'lucide-react';
import BorrowForm from './components/BorrowForm';
import ReturnForm from './components/ReturnForm';
import Header from './components/Header';
import BookStatus from './components/BookStatus';
import HistoryTable from './components/HistoryTable';
import AdminPanel from './components/AdminPanel';
import Swal from 'sweetalert2';

const DEFAULT_API_URL = "https://script.google.com/macros/s/AKfycbxRY16mJQ26Ubrs4uxaJASawvXVwk5PfrE_kCTBhevpplzWSmQ4ecU1-eIVRp0ouTGW/exec";

export type Book = {
  id: string;
  title: string;
  category: string; // เพิ่มฟิลด์หมวดหมู่
  status: 'available' | 'borrowed';
  borrower?: string;
  addedTime?: string;
};

export type Transaction = {
  id: string;
  bookId: string;
  bookTitle: string;
  borrower: string;
  studentId?: string;
  classLevel?: string;
  department?: string;
  phone?: string;
  borrowDate: string;
  borrowTime: string;
  dueDate?: string;
  returnDate?: string;
  returnTime?: string;
  status: 'active' | 'returned';
};

export enum Tab {
  STATUS = 'status',
  BORROW = 'borrow',
  RETURN = 'return',
  HISTORY = 'history',
  ADMIN = 'admin'
}

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>(Tab.STATUS);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  const [apiUrl, setApiUrl] = useState<string>(() => {
    return localStorage.getItem('library_api_url') || DEFAULT_API_URL;
  });

  const [books, setBooks] = useState<Book[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  // ฟังก์ชันตรวจสอบรายการเกินกำหนด
  const checkOverdue = (txs: Transaction[]) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const overdueCount = txs.filter(tx => {
      if (tx.status !== 'active' || !tx.dueDate) return false;
      
      const parts = tx.dueDate.split('/');
      if (parts.length === 3) {
        const d = parseInt(parts[0]);
        const m = parseInt(parts[1]) - 1;
        const y = parseInt(parts[2]) - 543;
        const dueDate = new Date(y, m, d);
        return dueDate < today;
      }
      return false;
    }).length;

    if (overdueCount > 0) {
      Swal.fire({
        icon: 'warning',
        title: 'พบรายการเกินกำหนดส่ง!',
        text: `มีหนังสือค้างส่งทั้งหมด ${overdueCount} เล่ม โปรดตรวจสอบที่หน้าประวัติ`,
        toast: true,
        position: 'top-end',
        timer: 5000,
        showConfirmButton: false,
        timerProgressBar: true,
        background: '#fff1f2',
        color: '#be123c'
      });
    }
  };

  const fetchData = async (showToast = false) => {
    if (!apiUrl || apiUrl === "") {
      setLoading(false);
      return;
    }

    try {
      if (showToast) setIsRefreshing(true);
      else setLoading(true);

      const response = await fetch(`${apiUrl}?action=getData`);
      const result = await response.json();
      
      if (result.status === 'success') {
        setBooks(result.books);
        setTransactions(result.transactions);
        
        if (!showToast) {
          checkOverdue(result.transactions);
        }

        if (showToast) {
          Swal.fire({ 
            icon: 'success', 
            title: 'อัปเดตข้อมูลสำเร็จ', 
            toast: true, 
            position: 'top-end', 
            timer: 2000, 
            showConfirmButton: false,
          });
        }
      }
    } catch (error) {
      console.error("Fetch Error:", error);
      if (showToast) {
        Swal.fire({ icon: 'error', title: 'การเชื่อมต่อขัดข้อง', text: 'โปรดตรวจสอบ API URL อีกครั้ง' });
      }
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [apiUrl]);

  const handleBorrow = async (bookIds: string[], borrower: string, studentId: string, classLevel: string, department: string, phone: string, borrowDate: string, dueDate: string) => {
    const validIds = bookIds.filter(id => id !== '');
    if (validIds.length === 0) return;

    setBooks(prev => prev.map(b => validIds.includes(b.id) ? { ...b, status: 'borrowed', borrower } : b));
    setActiveTab(Tab.STATUS);

    try {
      const promises = validIds.map(bookId => {
        const book = books.find(b => b.id === bookId);
        return fetch(apiUrl, {
          method: 'POST',
          mode: 'no-cors',
          body: JSON.stringify({ 
            action: 'borrow', 
            bookId, 
            bookTitle: book?.title || 'Unknown',
            borrower, 
            studentId,
            classLevel,
            department,
            phone,
            date: borrowDate, 
            dueDate 
          })
        });
      });

      await Promise.all(promises);
      fetchData(false);
    } catch (e) { 
      console.error(e); 
      Swal.fire('เกิดข้อผิดพลาด', 'ไม่สามารถบันทึกข้อมูลบางรายการได้', 'error');
    }
  };

  const handleReturn = async (bookIds: string[], date: string) => {
    const validIds = bookIds.filter(id => id !== '');
    if (validIds.length === 0) return;

    setBooks(prev => prev.map(b => validIds.includes(b.id) ? { ...b, status: 'available', borrower: undefined } : b));
    setActiveTab(Tab.STATUS);

    try {
      const promises = validIds.map(bookId => {
        return fetch(apiUrl, {
          method: 'POST',
          mode: 'no-cors',
          body: JSON.stringify({ action: 'return', bookId, date })
        });
      });
      await Promise.all(promises);
      fetchData(false);
    } catch (e) { 
      console.error(e);
      Swal.fire('เกิดข้อผิดพลาด', 'ไม่สามารถคืนหนังสือบางรายการได้', 'error');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <div className="relative">
          <Loader2 className="text-indigo-600 animate-spin" size={56} />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-2 h-2 bg-indigo-600 rounded-full animate-ping"></div>
          </div>
        </div>
        <h2 className="text-lg font-semibold text-slate-800 mt-6 tracking-wide">กำลังเข้าสู่ระบบ Library Buddy</h2>
        <p className="text-slate-400 text-sm mt-1 animate-pulse">โปรดรอสักครู่...</p>
      </div>
    );
  }

  const tabs = [
    { id: Tab.STATUS, label: 'คลังหนังสือ', icon: <LayoutDashboard size={20}/> },
    { id: Tab.BORROW, label: 'ยืม', icon: <BookOpen size={20}/> },
    { id: Tab.RETURN, label: 'คืน', icon: <RotateCcw size={20}/> },
    { id: Tab.HISTORY, label: 'ประวัติ', icon: <History size={20}/> },
    { id: Tab.ADMIN, label: 'ตั้งค่าระบบ', icon: <ShieldCheck size={20}/> }
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col selection:bg-indigo-100">
      <Header isAdmin={isAdminLoggedIn} />
      
      <main className="flex-grow container mx-auto px-4 sm:px-6 py-6 max-w-5xl">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-8 sticky top-[88px] z-40">
          <nav className="flex-grow flex bg-white rounded-2xl shadow-sm p-1.5 border border-slate-200 overflow-x-auto no-scrollbar gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-[80px] sm:min-w-0 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 py-2.5 sm:py-3 px-2 sm:px-4 rounded-xl transition-all duration-300 ${
                  activeTab === tab.id 
                    ? `bg-indigo-600 text-white shadow-lg shadow-indigo-100` 
                    : 'text-slate-500 hover:bg-slate-50 hover:text-indigo-600'
                }`}
              >
                <span className={activeTab === tab.id ? 'scale-110' : ''}>{tab.icon}</span>
                <span className="text-[10px] sm:text-sm font-semibold tracking-tight whitespace-nowrap">{tab.label}</span>
              </button>
            ))}
          </nav>
          
          <button 
            onClick={() => fetchData(true)}
            disabled={isRefreshing}
            className={`flex items-center justify-center gap-2 px-6 py-4 sm:py-0 sm:h-full bg-white border border-slate-200 rounded-2xl text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 shadow-sm transition-all active:scale-95 ${isRefreshing ? 'opacity-70 cursor-not-allowed' : ''}`}
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw size={18} className={isRefreshing ? 'animate-spin text-indigo-500' : ''} />
            <span className="sm:hidden text-sm font-bold uppercase tracking-widest">รีเฟรชข้อมูล</span>
          </button>
        </div>

        <div className="bg-white rounded-[2rem] shadow-sm p-5 sm:p-10 border border-slate-200 min-h-[60vh] relative">
          <div className="animate-in slide-in-from-bottom-2 duration-500">
            {activeTab === Tab.STATUS && <BookStatus books={books} />}
            {activeTab === Tab.BORROW && <BorrowForm availableBooks={books.filter(b => b.status === 'available')} onBorrow={handleBorrow} />}
            {activeTab === Tab.RETURN && <ReturnForm borrowedBooks={books.filter(b => b.status === 'borrowed')} onReturn={handleReturn} />}
            {activeTab === Tab.HISTORY && <HistoryTable transactions={transactions} />}
            {activeTab === Tab.ADMIN && (
              <AdminPanel 
                books={books} 
                setBooks={setBooks} 
                isLoggedIn={isAdminLoggedIn} 
                setIsLoggedIn={setIsAdminLoggedIn}
                setTransactions={setTransactions}
                apiUrl={apiUrl}
                setApiUrl={setApiUrl}
              />
            )}
          </div>
        </div>
      </main>

      <footer className="py-8 text-center bg-white border-t border-slate-100">
        <p className="text-slate-900 font-bold text-lg tracking-tight">Library Buddy</p>
        <p className="text-slate-400 text-xs mt-1 font-medium">Smart Library Management System © 2025</p>
      </footer>
    </div>
  );
};

export default App;
