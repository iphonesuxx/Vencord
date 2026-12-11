/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import * as DataStore from "@api/DataStore";
import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { sendMessage } from "@utils/discord";
import { createRoot, React, ReactDOM, SelectedChannelStore, showToast, useEffect, useState } from "@webpack/common";

const MessageActions = findByPropsLazy("sendMessage", "_sendMessage");
const STORAGE_KEY = "GifOrganizer_Folders_v1";

interface SavedGif {
    id: string;
    url: string;
    previewUrl: string;
}

interface GifFolder {
    id: string;
    name: string;
    color: string;
    gifs: SavedGif[];
}

let cachedFolders: GifFolder[] = [];
const listeners = new Set<() => void>();

function notifyListeners() {
    listeners.forEach(fn => fn());
}

async function loadFolders(): Promise<GifFolder[]> {
    const data = await DataStore.get<GifFolder[]>(STORAGE_KEY);
    cachedFolders = Array.isArray(data) ? data : [];
    return cachedFolders;
}

async function saveFolders(updated: GifFolder[]) {
    cachedFolders = updated;
    await DataStore.set(STORAGE_KEY, updated);
    notifyListeners();
}

function sendGifToChat(url: string) {
    const channelId = SelectedChannelStore.getChannelId();
    if (!channelId) {
        showToast({ text: "No active channel selected!", variant: "critical" });
        return;
    }
    sendMessage(channelId, { content: url });
}


/* Native Vector SVG Icons (Zero Emojis) */
function DiscordServerCompassIcon() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm3.74 6.26-2.12 5.3a1 1 0 0 1-.56.56l-5.3 2.12a.4.4 0 0 1-.52-.52l2.12-5.3a1 1 0 0 1 .56-.56l5.3-2.12a.4.4 0 0 1 .52.52ZM12 13.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Z" />
        </svg>
    );
}

function FolderSvg({ color }: { color: string; }) {
    return (
        <svg width="19" height="19" viewBox="0 0 24 24" fill={color}>
            <path d="M10 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" />
        </svg>
    );
}

function PlusSvg({ size = 16 }: { size?: number; }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
        </svg>
    );
}

function MinusSvg({ size = 16 }: { size?: number; }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M5 12h14" />
        </svg>
    );
}

function BackArrowSvg() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
    );
}/* Global Modal Portal so "+" works from both Chat GIFs and GIF Picker */
let openCreateModalGlobal: (() => void) | null = null;
let openSaveModalGlobal: ((target: { url: string; previewUrl: string; }) => void) | null = null;

function GlobalModalsPortal() {
    const [folders, setFolders] = useState<GifFolder[]>(cachedFolders);
    const [isCreating, setIsCreating] = useState(false);
    const [newName, setNewName] = useState("");
    const [newColor, setNewColor] = useState("#5865f2");

    const [saveTarget, setSaveTarget] = useState<{ url: string; previewUrl: string; } | null>(null);
    const [selectedFolderId, setSelectedFolderId] = useState<string>("");

    useEffect(() => {
        loadFolders().then(setFolders);
        const sub = () => setFolders([...cachedFolders]);
        listeners.add(sub);

        openCreateModalGlobal = () => setIsCreating(true);
        openSaveModalGlobal = target => setSaveTarget(target);

        return () => {
            listeners.delete(sub);
            openCreateModalGlobal = null;
            openSaveModalGlobal = null;
        };
    }, []);

    useEffect(() => {
        if (folders.length > 0 && !folders.some(f => f.id === selectedFolderId)) {
            setSelectedFolderId(folders[0].id);
        }
    }, [folders, selectedFolderId]);

    const handleCreateFolder = async () => {
        const trimmed = newName.trim();
        if (!trimmed) return;
        const created: GifFolder = {
            id: crypto.randomUUID(),
            name: trimmed,
            color: newColor,
            gifs: []
        };
        await saveFolders([...folders, created]);
        setNewName("");
        setIsCreating(false);
    };

    const handleSaveGifToFolder = async () => {
        if (!saveTarget || !selectedFolderId) return;
        const updated = folders.map(folder => {
            if (folder.id !== selectedFolderId) return folder;
            if (folder.gifs.some(g => g.url === saveTarget.url)) return folder;
            return {
                ...folder,
                gifs: [
                    ...folder.gifs,
                    {
                        id: crypto.randomUUID(),
                        url: saveTarget.url,
                        previewUrl: saveTarget.previewUrl
                    }
                ]
            };
        });
        await saveFolders(updated);
        showToast({ text: "Saved GIF to folder", variant: "success" });
        setSaveTarget(null);
    };

    return (
        <>
            {isCreating && (
                <div className="vc-gif-org-backdrop" onClick={() => setIsCreating(false)}>
                    <div className="vc-gif-org-modal" onClick={e => e.stopPropagation()}>
                        <h3>Create GIF Folder</h3>
                        <p>Give your folder a name and choose a color</p>
                        <input
                            className="vc-gif-org-input-box"
                            type="text"
                            placeholder="Folder name..."
                            value={newName}
                            onChange={e => setNewName(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && handleCreateFolder()}
                            autoFocus
                        />
                        <div className="vc-gif-org-color-row">
                            <span>Folder color</span>
                            <input
                                className="vc-gif-org-color-picker"
                                type="color"
                                value={newColor}
                                onChange={e => setNewColor(e.target.value)}
                            />
                        </div>
                        <div className="vc-gif-org-modal-actions">
                            <button className="vc-gif-org-modal-btn primary" onClick={handleCreateFolder}>
                                Create Folder
                            </button>
                            <button className="vc-gif-org-modal-btn secondary" onClick={() => setIsCreating(false)}>
                                Go Back
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {saveTarget && (
                <div className="vc-gif-org-backdrop" onClick={() => setSaveTarget(null)}>
                    <div className="vc-gif-org-modal" onClick={e => e.stopPropagation()}>
                        <h3>Add to Folder</h3>
                        <p>Select a folder to save this GIF</p>
                        {folders.length === 0 ? (
                            <div className="vc-gif-org-input-box" style={{ color: "var(--text-muted)" }}>
                                Create a folder in the GIF sidebar first
                            </div>
                        ) : (
                            <select
                                className="vc-gif-org-input-box"
                                value={selectedFolderId}
                                onChange={e => setSelectedFolderId(e.target.value)}
                            >
                                {folders.map(f => (
                                    <option key={f.id} value={f.id}>
                                        {f.name}
                                    </option>
                                ))}
                            </select>
                        )}
                        <div className="vc-gif-org-modal-actions">
                            {folders.length > 0 && (
                                <button className="vc-gif-org-modal-btn primary" onClick={handleSaveGifToFolder}>
                                    Save GIF
                                </button>
                            )}
                            <button className="vc-gif-org-modal-btn secondary" onClick={() => setSaveTarget(null)}>
                                Go Back
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
function GifOrganizerDock({ contentWrapper }: { contentWrapper: HTMLElement; }) {
    const [folders, setFolders] = useState<GifFolder[]>(cachedFolders);
    const [activeFolderId, setActiveFolderId] = useState<string | null>(null);

    useEffect(() => {
        loadFolders().then(setFolders);
        const sub = () => setFolders([...cachedFolders]);
        listeners.add(sub);
        return () => {
            listeners.delete(sub);
        };
    }, []);

    useEffect(() => {
        const nativeGifContainer = contentWrapper.querySelector<HTMLElement>(
            '#gif-picker-tab-panel, [class*="gifPicker_"]'
        );
        if (!nativeGifContainer) return;

        if (activeFolderId) {
            nativeGifContainer.style.display = "none";
        } else {
            nativeGifContainer.style.display = "";
        }

        return () => {
            nativeGifContainer.style.display = "";
        };
    }, [activeFolderId, contentWrapper]);

    const handleDeleteFolder = async (id: string) => {
        await saveFolders(folders.filter(f => f.id !== id));
        if (activeFolderId === id) setActiveFolderId(null);
    };

    const handleRemoveGif = async (folderId: string, gifId: string) => {
        const updated = folders.map(f => {
            if (f.id !== folderId) return f;
            return { ...f, gifs: f.gifs.filter(g => g.id !== gifId) };
        });
        await saveFolders(updated);
        showToast({ text: "Removed GIF from folder", variant: "success" });
    };

    const activeFolder = folders.find(f => f.id === activeFolderId) || null;

    return (
        <>
            <div className="vc-gif-org-dock">
                <div className="vc-gif-org-rail-item">
                    <div className="vc-gif-org-pill" />
                    <button
                        className="vc-gif-org-tile add-btn"
                        onClick={() => openCreateModalGlobal?.()}
                        title="Create New Folder"
                    >
                        <PlusSvg size={18} />
                    </button>
                </div>

                <div className="vc-gif-org-divider" />

                <div className={`vc-gif-org-rail-item ${activeFolderId === null ? "active" : ""}`}>
                    <div className="vc-gif-org-pill" />
                    <button
                        className="vc-gif-org-tile home-btn"
                        onClick={() => setActiveFolderId(null)}
                        title="All GIFs & Favorites"
                    >
                        <DiscordServerCompassIcon />
                    </button>
                </div>

                {folders.map(folder => (
                    <div
                        key={folder.id}
                        className={`vc-gif-org-rail-item ${activeFolderId === folder.id ? "active" : ""}`}
                    >
                        <div className="vc-gif-org-pill" />
                        <button
                            className="vc-gif-org-tile"
                            onClick={() => setActiveFolderId(folder.id)}
                            title={folder.name}
                        >
                            <FolderSvg color={folder.color} />
                        </button>
                    </div>
                ))}
            </div>

            {activeFolder && ReactDOM.createPortal(
                <div className="vc-gif-org-folder-view">
                    <div className="vc-gif-org-folder-header">
                        <div className="vc-gif-org-header-left">
                            <button
                                className="vc-gif-org-back-btn"
                                onClick={() => setActiveFolderId(null)}
                                title="Back to Categories"
                            >
                                <BackArrowSvg />
                            </button>
                            <div className="vc-gif-org-folder-title">
                                <FolderSvg color={activeFolder.color} />
                                <span>{activeFolder.name}</span>
                                <span className="vc-gif-org-count-badge">({activeFolder.gifs.length})</span>
                            </div>
                        </div>
                        <button
                            className="vc-gif-org-delete-btn"
                            onClick={() => handleDeleteFolder(activeFolder.id)}
                        >
                            Delete Folder
                        </button>
                    </div>

                    {activeFolder.gifs.length === 0 ? (
                        <div style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 12 }}>
                            No GIFs in this folder yet. Hover over any GIF in the picker or chat and click + to save it here.
                        </div>
                    ) : (
                        <div className="vc-gif-org-grid">
                            {activeFolder.gifs.map(gif => (
                                <div
                                    key={gif.id}
                                    className="vc-gif-org-gif-card"
                                    onClick={() => sendGifToChat(gif.url)}
                                >
                                    {gif.previewUrl.endsWith(".mp4") ? (
                                        <video src={gif.previewUrl} autoPlay loop muted playsInline />
                                    ) : (
                                        <img src={gif.previewUrl} alt="Saved GIF" />
                                    )}
                                    <button
                                        className="vc-gif-org-action-btn remove"
                                        title="Remove from Folder"
                                        onClick={e => {
                                            e.stopPropagation();
                                            e.preventDefault();
                                            handleRemoveGif(activeFolder.id, gif.id);
                                        }}
                                    >
                                        <MinusSvg size={15} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>,
                contentWrapper
            )}
        </>
    );
}

let observer: MutationObserver | null = null;
let dockRoot: any = null;
let modalRoot: any = null;

function createPlusButton(getMediaSrc: () => string) {
    const btn = document.createElement("button");
    btn.className = "vc-gif-org-action-btn add";
    btn.title = "Add to Folder";
    btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
    btn.addEventListener("click", e => {
        e.stopPropagation();
        e.preventDefault();
        const src = getMediaSrc();
        if (!src) return;
        openSaveModalGlobal?.({ url: src, previewUrl: src });
    });
    return btn;
}

function scanDOM() {
    const chatMediaWrappers = document.querySelectorAll<HTMLElement>(
        '[class*="messageAttachment_"] [class*="imageWrapper_"], [class*="embedMedia_"] [class*="imageWrapper_"]'
    );
    chatMediaWrappers.forEach(wrapper => {
        if (wrapper.dataset.vcGifChatInjected) return;
        const video = wrapper.querySelector<HTMLVideoElement>("video");
        const img = wrapper.querySelector<HTMLImageElement>("img");
        const src = video?.getAttribute("src") || img?.getAttribute("src") || "";
        const isGif = Boolean(video) || /\.gif(\?|$)/i.test(src) || src.includes("tenor.com") || src.includes("klipy") || src.includes("giphy.com");
        if (!isGif || !src) return;

        wrapper.dataset.vcGifChatInjected = "true";
        wrapper.classList.add("vc-gif-org-chat-host");
        if (getComputedStyle(wrapper).position === "static") {
            wrapper.style.position = "relative";
        }

        wrapper.appendChild(
            createPlusButton(() => {
                const v = wrapper.querySelector<HTMLVideoElement>("video");
                const i = wrapper.querySelector<HTMLImageElement>("img");
                return v?.getAttribute("src") || i?.getAttribute("src") || src;
            })
        );
    });

    const drawer = document.querySelector<HTMLElement>(
        '[class*="positionContainer_"] > [class*="drawerSizingWrapper_"], [class*="drawerSizingWrapper_"]'
    );
    const contentWrapper = drawer?.querySelector<HTMLElement>('[class*="contentWrapper_"]') || drawer;
    const gifTabSelected = document.querySelector('#gif-picker-tab[aria-selected="true"]');

    if (!drawer || !contentWrapper || !gifTabSelected) {
        if (dockRoot) {
            dockRoot.unmount();
            dockRoot = null;
        }
        document.querySelector(".vc-gif-org-mount")?.remove();
        if (drawer) delete drawer.dataset.vcGifOrgMounted;
        return;
    }

    const drawerRect = drawer.getBoundingClientRect();
    const contentRect = contentWrapper.getBoundingClientRect();
    if (contentRect.height > 0) {
        drawer.style.setProperty("--vc-gif-dock-top", `${contentRect.top - drawerRect.top}px`);
        drawer.style.setProperty("--vc-gif-dock-height", `${contentRect.height}px`);
    }

    const targetStyleEl = getComputedStyle(contentWrapper).borderTopWidth !== "0px" ? contentWrapper : drawer;
    const computed = getComputedStyle(targetStyleEl);
    if (computed.backgroundColor && computed.backgroundColor !== "rgba(0, 0, 0, 0)") {
        drawer.style.setProperty("--vc-gif-dock-bg", computed.backgroundColor);
    }
    if (computed.borderTopWidth && computed.borderTopWidth !== "0px") {
        drawer.style.setProperty(
            "--vc-gif-dock-border",
            `${computed.borderTopWidth} ${computed.borderTopStyle} ${computed.borderTopColor}`
        );
    }

    if (!drawer.dataset.vcGifOrgMounted) {
        drawer.dataset.vcGifOrgMounted = "true";
        drawer.style.overflow = "visible";
        contentWrapper.style.overflow = "visible";

        const mountPoint = document.createElement("div");
        mountPoint.className = "vc-gif-org-mount";
        mountPoint.style.display = "contents";
        drawer.appendChild(mountPoint);

        if (dockRoot) dockRoot.unmount();
        dockRoot = createRoot(mountPoint);
        dockRoot.render(<GifOrganizerDock contentWrapper={contentWrapper} />);
    }

    const gifTiles = contentWrapper.querySelectorAll<HTMLElement>('[class*="result_"]');
    gifTiles.forEach(tile => {
        if (tile.dataset.vcGifPlusInjected) return;
        tile.dataset.vcGifPlusInjected = "true";

        tile.appendChild(
            createPlusButton(() => {
                const media = tile.querySelector<HTMLVideoElement | HTMLImageElement>("video, img");
                return media?.getAttribute("src") || "";
            })
        );
    });
}

export default definePlugin({
    name: "GifOrganizer",
    description: "Adds a native server-rail folder dock to Discord's GIF picker and keeps the expression drawer open when inserting GIFs, stickers, or emojis.",
    authors: [{ name: "iphonesucks", id: 1311324800320409661n }],

    patches: [
        {
            find: "closeExpressionPicker",
            replacement: {
                match: /closeExpressionPicker\(\)\{/g,
                replace: "closeExpressionPicker(){if(arguments[0]!=='force')return;"
            }
        }
    ],

    start() {
        loadFolders();

        const modalHost = document.createElement("div");
        modalHost.id = "vc-gif-org-global-modals";
        document.body.appendChild(modalHost);
        modalRoot = createRoot(modalHost);
        modalRoot.render(<GlobalModalsPortal />);

        observer = new MutationObserver(() => scanDOM());
        observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    },

    stop() {
        observer?.disconnect();
        observer = null;
        if (dockRoot) {
            dockRoot.unmount();
            dockRoot = null;
        }
        if (modalRoot) {
            modalRoot.unmount();
            modalRoot = null;
        }
        document.getElementById("vc-gif-org-global-modals")?.remove();
    }
});
