"use client";

import { X, User, LogOut } from "lucide-react";
import { signIn, signOut, useSession } from "next-auth/react";
import NavLink from "./NavLink";

interface MobileMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function MobileMenu({ isOpen, onClose }: MobileMenuProps) {
  const { data: session, status } = useSession();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-black/20" onClick={onClose} />

      {/* Menu */}
      <div className="fixed right-0 top-0 h-full w-64 bg-white shadow-xl">
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-semibold">Menu</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-md transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="p-4 space-y-2">
          <NavLink
            href="/"
            onClick={onClose}
            className="block w-full text-left"
          >
            Agent Network
          </NavLink>
          <NavLink
            href="/metrics"
            onClick={onClose}
            className="block w-full text-left"
          >
            Metrics Dashboard
          </NavLink>
          <NavLink
            href="/mcp"
            onClick={onClose}
            className="block w-full text-left"
          >
            MCP Hub
          </NavLink>
          {session && (
            <NavLink
              href="/profile"
              onClick={onClose}
              className="block w-full text-left"
            >
              Profile
            </NavLink>
          )}

          {/* Auth Section */}
          <div className="pt-4 border-t border-gray-200 mt-4">
            {status === "loading" ? (
              <div className="animate-pulse">
                <div className="h-8 w-full bg-gray-200 rounded"></div>
              </div>
            ) : session ? (
              <div className="space-y-3">
                <div className="flex items-center space-x-2 px-3 py-2">
                  <User size={20} className="text-gray-600" />
                  <span className="text-sm font-medium text-gray-700 truncate">
                    {session.user?.name || session.user?.email}
                  </span>
                </div>
                <button
                  onClick={() => {
                    signOut();
                    onClose();
                  }}
                  className="flex items-center space-x-2 w-full px-3 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
                >
                  <LogOut size={16} />
                  <span>Sign out</span>
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  signIn();
                  onClose();
                }}
                className="w-full px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
              >
                Sign in
              </button>
            )}
          </div>
        </nav>
      </div>
    </div>
  );
}
