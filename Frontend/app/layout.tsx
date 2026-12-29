import "./globals.css";
import { CartProvider } from "@/context/CartContext";
import { AuthProvider } from "@/context/AuthContext";
import { Navbar } from "@/components/Navbar";
import { CartDrawer } from "@/components/CartDrawer";
import { PortfolioBanner } from "@/components/PortfolioBanner";
import { AIConciergeWidget } from "@/components/AIConciergeWidget";
  


export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-gray-900">
        <CartProvider>
          <AuthProvider>
            <PortfolioBanner/>
            <Navbar />
            <CartDrawer />
            <AIConciergeWidget/>
            {children}
          </AuthProvider>
        </CartProvider>
      </body>
    </html>
  );
}