import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { color, Heading, radius, TextButton } from "../../ui";

/** The year the Anzeigetafel was first released, where the copyright starts. */
const FIRST_YEAR = 2026;

export function Copyright() {
  const year = new Date().getFullYear();
  return (
    <>
      © {year > FIRST_YEAR ? `${FIRST_YEAR}-${year}` : FIRST_YEAR} by{" "}
      <FooterLink href="https://lausek.eu">lausek</FooterLink>
      {/* The crests are found with FuPa's club search. */}
      {" | "}made with help from <FooterLink href="https://www.fupa.net">fupa.net</FooterLink>
    </>
  );
}

/** A link in the footer, as quiet as the text around it. */
function FooterLink(props: { href: string; children: string }) {
  return (
    <a
      href={props.href}
      target="_blank"
      rel="noopener"
      style={{
        color: "inherit",
        "text-decoration": "underline",
        "text-decoration-color": color.line,
        "text-underline-offset": "3px",
      }}
    >
      {props.children}
    </a>
  );
}

/** A page in the top bar's navigation. */
export function NavTab(props: { active: boolean; onClick: () => void; children: string }) {
  return (
    <TextButton
      active={props.active}
      aria-current={props.active ? "page" : undefined}
      onClick={() => props.onClick()}
      style={{
        padding: "6px 12px",
        "border-radius": radius.small,
        ...(props.active && {
          "font-weight": 600,
          "text-decoration": "underline",
          "text-underline-offset": "6px",
        }),
      }}
    >
      {props.children}
    </TextButton>
  );
}

/**
 * The app's icon and name: small in the top bar, large and centred above the start page's tiles,
 * where the top bar shows nothing. In the top bar, a click on it goes back to the start page.
 */
export function AppTitle(props: { large?: boolean; onClick?: () => void }) {
  const size = () => (props.large ? "48px" : "28px");
  const inner = (): JSX.CSSProperties => ({
    display: "inline-flex",
    "align-items": "center",
    gap: props.large ? "14px" : "10px",
  });
  const content = () => (
    <>
      <img
        src={`${import.meta.env.BASE_URL}favicon.svg`}
        alt=""
        style={{ width: size(), height: size() }}
      />
      Anzeigetafel
    </>
  );
  return (
    <Heading
      as="h1"
      size={props.large ? "large" : "medium"}
      style={{
        display: "flex",
        // Larger than the tiles' headings, as it names the whole app.
        ...(props.large && {
          "justify-content": "center",
          "margin-bottom": "8px",
          "font-size": "34px",
        }),
      }}
    >
      <Show when={props.onClick} fallback={<span style={inner()}>{content()}</span>}>
        {(onClick) => (
          <TextButton
            title="Zur Startseite"
            onClick={() => onClick()()}
            style={{ ...inner(), font: "inherit", color: "inherit", padding: 0 }}
          >
            {content()}
          </TextButton>
        )}
      </Show>
    </Heading>
  );
}
