import { Download, Printer } from 'lucide-react';

export default function ReportActions({ onPrint, onExcel, compact = false }) {
  return (
    <div className={compact ? 'report-actions' : 'report-toolbar'}>
      <button className="btn btn-secondary" onClick={onPrint}>
        <Printer size={15} />
        Print / Export PDF
      </button>
      {onExcel && (
        <button className="btn btn-primary" onClick={onExcel}>
          <Download size={15} />
          Export Excel
        </button>
      )}
    </div>
  );
}
