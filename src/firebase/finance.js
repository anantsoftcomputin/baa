import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./config";

export const loadFinance = async () => {
  const names = [
    "users",
    "payments",
    "paymentOrders",
    "invoices",
    "eventRegistrations",
  ];
  const snapshots = await Promise.all(
    names.map((name) => getDocs(collection(db, name))),
  );
  const settings = await getDoc(doc(db, "financeSettings", "issuer"));
  return {
    ...Object.fromEntries(
      names.map((name, i) => [
        name,
        snapshots[i].docs.map((s) => ({ ...s.data(), id: s.id })),
      ]),
    ),
    issuer: settings.exists()
      ? settings.data()
      : {
          name: "Bhavan's Alumni Association",
          address: "",
          email: "support@bhavansalumniassociation.org",
          phone: "",
        },
  };
};
export const saveFinanceIssuer = (issuer) =>
  setDoc(doc(db, "financeSettings", "issuer"), {
    name: issuer.name.trim(),
    address: issuer.address.trim(),
    email: issuer.email.trim(),
    phone: issuer.phone.trim(),
    updatedAt: serverTimestamp(),
  });
const call = async (name, data) =>
  (await httpsCallable(functions, name)(data)).data;
export const issueInvoice = (paymentId) => call("issueInvoice", { paymentId });
export const voidInvoice = (invoiceId, reason) =>
  call("voidInvoice", { invoiceId, reason });
export const reconcilePayment = (orderId) =>
  call("adminReconcilePayment", { orderId });
