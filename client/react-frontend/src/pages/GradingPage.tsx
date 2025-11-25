import { useParams } from "react-router-dom";

export default function GradingPage() {
  const { slotId } = useParams();
  return <h1>Grading Slot {slotId}</h1>;
}