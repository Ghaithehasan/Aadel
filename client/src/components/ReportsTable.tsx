import { Link } from "react-router-dom";
import type { ReportRecordView } from "../types/api";
import { formatDateAr } from "../utils/format";
import { AssessmentStateBadge } from "./StatusBadge";

export function ReportsTable({ rows }: { rows: ReportRecordView[] }) {
  return (
    <table className="records">
      <thead>
        <tr>
          <th scope="col">الرقم المرجعي</th>
          <th scope="col">الجامعة المصدر</th>
          <th scope="col">الجامعة المستهدفة</th>
          <th scope="col">تاريخ الإنشاء</th>
          <th scope="col">الحالة</th>
          <th scope="col">
            <span className="sr-only">الإجراء</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} data-report-id={r.id}>
            <td data-label="الرقم المرجعي">
              <span className="en num font-semibold text-navy">{r.reference}</span>
            </td>
            <td data-label="الجامعة المصدر">
              <span className="en" title={r.sourceUniversity}>
                {r.sourceShort}
              </span>
            </td>
            <td data-label="الجامعة المستهدفة">{r.targetUniversity}</td>
            <td data-label="تاريخ الإنشاء">{formatDateAr(r.createdAt)}</td>
            <td data-label="الحالة">
              <AssessmentStateBadge state={r.state} />
            </td>
            <td className="wide md:text-left">
              <Link
                className="btn btn-secondary w-full md:w-auto"
                to={r.state === "DRAFT" ? `/confirm-courses?id=${encodeURIComponent(r.id)}` : `/reports/${encodeURIComponent(r.id)}`}
              >
                {r.state === "DRAFT" ? "متابعة التأكيد" : "عرض التقرير"}
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
