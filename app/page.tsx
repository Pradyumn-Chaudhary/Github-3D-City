import { CityClient } from "@/components/city/city-client";
import { getInitialCityData } from "@/lib/github/fetch-city-data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await getInitialCityData();
  return <CityClient initialData={data} />;
}
