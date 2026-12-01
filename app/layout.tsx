import "./globals.css";
import {config} from "../lib/config";
export const metadata={title:config.name,description:config.description};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
