import styles from "../welcome.module.css";
import { staffSession } from "../../lib/staff-auth";
export default async function VisitorLogPage() {
 const staff=await staffSession();
 return <main className={styles.screen}><header className={styles.brand}>AI Monetisation Intelligence</header><section className={styles.content}>
 <h1>Visitor log</h1>{staff?<form className={styles.form} method="post" action="/api/visitor-log"><button className={styles.button}>Download for Word</button></form>:<p><a href="/staff">Staff sign-in</a> is required to download the private visitor log.</p>}</section></main>;
}