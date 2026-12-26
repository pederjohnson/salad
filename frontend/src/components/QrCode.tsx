import { renderSVG } from "uqr";

/** A QR code that opens `url` when scanned. Fills its container's width. */
export default function QrCode(props: { url: string }) {
	const image = () =>
		`data:image/svg+xml,${encodeURIComponent(renderSVG(props.url))}`;

	return <img class="qr-code" src={image()} alt="QR code for checking in" />;
}
