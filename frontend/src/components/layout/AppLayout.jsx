/**
 * components/layout/AppLayout.jsx
 * 全站布局：Header + Content(Outlet) + Footer + 悬浮对比条
 */
import { Outlet } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import CompareBar from '../motor/CompareBar';

export default function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Header />
      <main className="flex-1 pb-16">
        <Outlet />
      </main>
      <Footer />
      <CompareBar />
    </div>
  );
}
