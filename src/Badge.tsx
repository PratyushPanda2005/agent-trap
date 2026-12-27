export function Badge({ value }: { value: string }) {
  return <span className={"badge " + value}>● &nbsp;{value}</span>;
}
