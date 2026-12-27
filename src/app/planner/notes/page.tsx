import { Card, PageTitle } from '@/components/PlannerUI';
import { NOTES } from '@/lib/plannerData';

export default function NotesPage() {
  return (
    <>
      <PageTitle title="Notes">Assumptions and limitations behind the numbers.</PageTitle>
      <Card>
        <ol className="list-decimal pl-5 space-y-3 text-sm leading-relaxed marker:font-bold marker:text-[#F46C6C]">
          {NOTES.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ol>
      </Card>
    </>
  );
}
