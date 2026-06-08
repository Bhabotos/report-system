export default function ApprovalBadge({ status = 'Submitted' }) {
  return (
    <span className={`approval-badge approval-${status.toLowerCase()}`}>
      {status}
    </span>
  );
}
