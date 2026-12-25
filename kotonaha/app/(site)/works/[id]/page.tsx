import {
  ArticlePage,
  articleMetadata,
} from "@/components/article/article-page";

export const generateMetadata = articleMetadata;

export default function WorkPage(props: PageProps<"/works/[id]">) {
  return <ArticlePage section="works" {...props} />;
}
