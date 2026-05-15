"use client";

import Link from "next/link";
import { Authenticated, Unauthenticated, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useState, useEffect, useRef } from "react";
import { AuthForm } from "./AuthForm";
import { SearchBar } from "./SearchBar";
import { User } from "lucide-react";
import { api } from "../convex/_generated/api";
import { motion, AnimatePresence } from "framer-motion";

export function Navbar() {
  const { signOut } = useAuthActions();
  const [showAuth, setShowAuth] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const user = useQuery(api.users.viewer);
  const dropdownRef = useRef(null);

  // Auto-close modal on successful authentication
  useEffect(() => {
    if (user && showAuth) {
      setShowAuth(false);
    }
  }, [user, showAuth]);

  // Global click-away listener
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    }

    if (showDropdown) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showDropdown]);

  return (
    <>
      <nav className="py-4 md:py-6 px-6 md:px-8 sticky top-0 bg-background/90 backdrop-blur-xl z-50 animate-editorial">
        <div className="max-w-screen-2xl mx-auto flex justify-between items-center gap-4">
          <Link
            href="/"
            className="text-xl md:text-3xl font-serif tracking-tighter text-foreground hover:text-accent transition-colors flex-shrink-0"
          >
            Passage.
          </Link>

          <div className="flex-1 flex justify-center max-w-sm md:max-w-md">
            <SearchBar />
          </div>

          <div className="flex items-center gap-4 md:gap-8 font-sans text-md uppercase tracking-widest font-medium flex-shrink-0">
            <Unauthenticated>
              <button
                onClick={() => setShowAuth(!showAuth)}
                className="text-accent hover:opacity-70 transition-opacity"
              >
                Connexion
              </button>
            </Unauthenticated>

            <Authenticated>
              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setShowDropdown(!showDropdown)}
                  className="flex items-center gap-2 hover:text-accent transition-colors py-2"
                >
                  <User className="w-6 h-6 opacity-40" />
                </button>

                <AnimatePresence>
                  {showDropdown && (
                    <motion.div
                      initial={{ opacity: 0, y: -10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.95 }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                      className="absolute right-0 mt-4 w-56 bg-background border border-white/10 shadow-2xl z-[70] p-2 origin-top-right"
                    >
                      <div className="px-4 py-3 border-b border-white/5 mb-2">
                        <p className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold mb-1">
                          Bibliophile
                        </p>
                        <p className="font-serif italic text-lg truncate">
                          {user?.displayName || user?.email?.split("@")[0]}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <Link
                          href="/sanctuaire"
                          className="block px-4 py-3 text-sm uppercase tracking-widest hover:bg-white/5 transition-colors"
                          onClick={() => setShowDropdown(false)}
                        >
                          Profil
                        </Link>
                        <Link
                          href="/avis"
                          className="block px-4 py-3 text-sm uppercase tracking-widest hover:bg-white/5 transition-colors"
                          onClick={() => setShowDropdown(false)}
                        >
                          Reviews
                        </Link>
                        <Link
                          href="/ma-liste"
                          className="block px-4 py-3 text-sm uppercase tracking-widest hover:bg-white/5 transition-colors"
                          onClick={() => setShowDropdown(false)}
                        >
                          Watchlist
                        </Link>
                      </div>

                      <div className="mt-2 pt-2 border-t border-white/5">
                        <button
                          onClick={() => {
                            setShowDropdown(false);
                            signOut();
                          }}
                          className="w-full text-left px-4 py-3 text-sm uppercase tracking-widest text-accent hover:bg-accent/5 transition-colors font-bold"
                        >
                          Se déconnecter
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </Authenticated>
          </div>
        </div>
        <div className="editorial-divider mt-4 md:mt-6" />
      </nav>

      {showAuth && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-md animate-in fade-in duration-500 p-4">
          <div className="relative w-full max-w-sm animate-editorial">
            <button
              onClick={() => setShowAuth(false)}
              className="absolute -top-12 right-0 text-foreground/40 font-serif italic hover:text-foreground transition-colors p-2"
            >
              Fermer
            </button>
            <AuthForm />
          </div>
        </div>
      )}
    </>
  );
}
