import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Watch from "@/ui/pages/Watch";
import { getCameraWithRelated } from "@/src/application/get-camera";
export const revalidate = 300;
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = getCameraWithRelated(decodeURIComponent(id));
  return { title: data ? `${data.camera.nama} — CCTVID` : "CCTVID" };
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = getCameraWithRelated(decodeURIComponent(id));
  if (!data) notFound();
  return <Watch camera={data.camera as never} related={data.related as never} totalCameras={data.totalCameras} />;
}
