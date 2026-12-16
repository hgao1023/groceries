export function PageHeading({ title, line }: { title: string; line: string }) {
  return (
    <div className="mb-4">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-1 text-sm text-gray-500">{line}</p>
    </div>
  );
}
