import { SolanaHome } from "@/components/SolanaHome";
import { ZecHome } from "@/components/ZecHome";
import { ZEC_EDITION } from "@/lib/edition";

export default function Home() {
  return ZEC_EDITION ? <ZecHome /> : <SolanaHome />;
}
