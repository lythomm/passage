import "./globals.css";
import { ConvexClientProvider } from "./ConvexClientProvider";
import { Navbar } from "./Navbar";
import { ToastProvider } from "./Toast";

export const metadata = {
  title: "Passage | Votre journal de lecture",
  description: "Évaluez, suivez et partagez votre voyage littéraire.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <ConvexClientProvider>
          <ToastProvider>
            <Navbar />
            {children}
          </ToastProvider>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
