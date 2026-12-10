import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, Empty, Shell } from "./Shell";
import { fieldClass } from "./RequestForm";

const questions = [
  { category: "Attendance", question: "Why is my check-in awaiting approval?", answer: "Payroll has recorded your submission. Check Attendance for its latest status." },
  { category: "Attendance", question: "What if I forgot to check in or out?", answer: "Open Attendance, then submit a correction for the date with the missing punch." },
  { category: "Attendance", question: "Why does mobile attendance ask for my location?", answer: "Payroll uses your location when checking a mobile punch against your assigned workplace." },
  { category: "Leave", question: "Can I cancel approved leave?", answer: "Only pending requests can be withdrawn in ESS. Ask HR to review any change to approved leave." },
  { category: "Leave", question: "How do I request compensatory off?", answer: "Select Compensatory off when applying for leave. Ask HR about eligibility and your balance." },
  { category: "Payslips", question: "When does my payslip appear?", answer: "Open Payroll → Payslips after the payroll month is locked or approved." },
  { category: "Profile", question: "How do I change my bank details or designation?", answer: "Contact HR through your employer’s approved channel to update these details in Payroll." },
] as const;
const categories = ["All", "Attendance", "Leave", "Payslips", "Profile"] as const;

export function WorkspaceFaq() {
  const [category, setCategory] = useState<(typeof categories)[number]>("All");
  const [query, setQuery] = useState("");
  const matches = questions.filter((item) => (category === "All" || item.category === category) && `${item.question} ${item.answer}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <Shell title="Frequently asked questions"><div className="max-w-3xl space-y-4">
    <input type="search" aria-label="Search questions" placeholder="Search questions" className={fieldClass} value={query} onChange={(event) => setQuery(event.target.value)} />
    <div className="flex flex-wrap gap-2" aria-label="FAQ categories">{categories.map((item) => <Button key={item} size="sm" variant={item === category ? "default" : "outline"} aria-pressed={item === category} onClick={() => setCategory(item)}>{item}</Button>)}</div>
    <Card>{matches.length ? <Accordion type="single" collapsible>{matches.map((item) => <AccordionItem key={item.question} value={item.question}><AccordionTrigger className="gap-4">{item.question}</AccordionTrigger><AccordionContent className="text-muted-foreground">{item.answer}</AccordionContent></AccordionItem>)}</Accordion> : <Empty>No matching questions.</Empty>}</Card>
    <Button asChild variant="outline"><Link to="/helpdesk">HR helpdesk</Link></Button>
  </div></Shell>;
}
