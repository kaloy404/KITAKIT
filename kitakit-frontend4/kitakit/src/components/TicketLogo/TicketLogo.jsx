import { Ticket } from "lucide-react";
import "./TicketLogo.css";

export default function TicketLogo({
  size = 48,
  className = "",
}) {
  return (
    <span
      className={`kit-ticket-logo ${className}`}
      style={{ "--ticket-logo-size": `${size}px` }}
      aria-hidden="true"
    >
      <Ticket
        className="kit-ticket-icon kit-ticket-icon--back"
      />

      <Ticket
        className="kit-ticket-icon kit-ticket-icon--front"
      />
    </span>
  );
}