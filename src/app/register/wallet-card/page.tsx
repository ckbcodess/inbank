import NewCustomerPage from "../new-customer/page";

/**
 * Use a Wallet or Card (/register/wallet-card). Opens the same onboarding as /register/new-customer for now; the
 * route exists so the wallet and card path can take its own steps without changing the address.
 */
export default function WalletCardRegisterPage() {
  return <NewCustomerPage />;
}
