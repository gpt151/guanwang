import { redirect } from "next/navigation";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function BlogPostRedirect({ params }: Props) {
  const { id } = await params;
  redirect(`/?post=${id}#blog`);
}
