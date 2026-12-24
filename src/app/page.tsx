import { DialSection } from "@/components/dial/dial";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Switchboard, ToolButtons } from "@/components/switchboard";

export default function Home() {
  return (
    <>
      <Header>
        <ToolButtons place="top" />
      </Header>
      <main id="main">
        <Switchboard />
        <DialSection />
      </main>
      <Footer />
    </>
  );
}
