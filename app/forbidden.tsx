import { StatusScreen } from "@/components/status-screen"

// Rendered, with a 403 status, wherever a page calls forbidden(). Next drops
// the page's own metadata in that case, so the title goes in the tree (React
// hoists it into <head>).
export default function Forbidden(): React.ReactElement {
  return (
    <>
      <title>Private area · amvsoft.tech</title>
      <StatusScreen code="403" />
    </>
  )
}
