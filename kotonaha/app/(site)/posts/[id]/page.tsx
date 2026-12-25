import {
  ArticlePage,
  articleMetadata,
} from "@/components/article/article-page";

export const generateMetadata = articleMetadata;

export default function PostPage(props: PageProps<"/posts/[id]">) {
  return <ArticlePage section="posts" {...props} />;
}
