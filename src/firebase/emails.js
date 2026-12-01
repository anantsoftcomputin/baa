import { httpsCallable } from "firebase/functions";
import { functions } from "./config";

export const recordFirstLogin = () => httpsCallable(functions, "recordFirstLogin")({});
