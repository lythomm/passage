"use client";

import { useState } from "react";
import { useAuthActions } from "@convex-dev/auth/react";

export function AuthForm() {
  const [step, setStep] = useState("signIn");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const { signIn } = useAuthActions();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    try {
      await signIn("password", { email, password, displayName, flow: step });
    } catch (err) {
      const msg = err.message || "";
      if (msg.includes("InvalidAccountId") || msg.includes("InvalidSecret") || msg.includes("invalid_account_id") || msg.includes("invalid_secret")) {
        setError("Email ou mot de passe incorrect.");
      } else if (msg.includes("AccountAlreadyExists")) {
        setError("Cet email est déjà utilisé.");
      } else {
        setError("Une erreur est survenue. Veuillez réessayer.");
      }
      console.error(err);
    }
  };

  return (
    <div className="w-full bg-background border border-muted p-6 sm:p-12 shadow-2xl">
      <div className="text-center mb-10 md:mb-14">
        <span className="text-[12px] uppercase tracking-[0.4em] text-accent block mb-4">
          Accès Membre
        </span>
        <h2 className="font-serif italic text-4xl md:text-5xl leading-none">
          {step === "signIn" ? "Connexion." : "Inscription."}
        </h2>
      </div>

      <form onSubmit={handleSubmit} className="space-y-8 md:space-y-10">
        <div className="space-y-6 md:space-y-8">
          {step === "signUp" && (
            <div className="relative group">
              <span className="absolute -top-5 left-0 text-[11px] uppercase tracking-widest opacity-40 transition-opacity group-focus-within:opacity-100">
                Pseudo
              </span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="ex: VictorH"
                className="w-full bg-transparent border-b border-muted py-3 focus:outline-none focus:border-accent font-serif italic text-xl transition-colors appearance-none"
                required
              />
            </div>
          )}
          <div className="relative group">
            <span className="absolute -top-5 left-0 text-[11px] uppercase tracking-widest opacity-40 transition-opacity group-focus-within:opacity-100">
              Adresse Email
            </span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="votre@email.com"
              className="w-full bg-transparent border-b border-muted py-3 focus:outline-none focus:border-accent font-serif italic text-xl transition-colors appearance-none"
              required
            />
          </div>
          <div className="relative group">
            <span className="absolute -top-5 left-0 text-[11px] uppercase tracking-widest opacity-40 transition-opacity group-focus-within:opacity-100">
              Mot de passe
            </span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8 caractères min."
              className="w-full bg-transparent border-b border-muted py-3 focus:outline-none focus:border-accent font-serif italic text-xl transition-colors appearance-none"
              required
            />
          </div>
        </div>

        {error && (
          <p className="text-[13px] text-red-400 font-serif italic animate-in fade-in slide-in-from-top-1">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="w-full py-4 md:py-6 bg-foreground text-background font-sans uppercase text-[12px] tracking-[0.2em] font-bold hover:bg-accent hover:text-white transition-all duration-500 rounded-none touch-manipulation"
        >
          {step === "signIn" ? "Se connecter" : "Créer mon profil"}
        </button>
      </form>

      <div className="mt-8 md:mt-12 text-center pt-6 md:pt-8 border-t border-muted/30">
        <button
          onClick={() => setStep(step === "signIn" ? "signUp" : "signIn")}
          className="text-[12px] uppercase tracking-widest opacity-40 hover:opacity-100 hover:text-accent transition-all py-2"
        >
          {step === "signIn"
            ? "Pas encore de compte ? S'inscrire"
            : "Déjà membre ? Se connecter"}
        </button>
      </div>
    </div>
  );
}
