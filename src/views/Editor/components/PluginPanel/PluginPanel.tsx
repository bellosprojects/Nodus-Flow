import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import { isCommandPaletteOpen, isPluginPanelOpen } from "../../Editor"
import styles from "./PluginPanel.module.css";
import { nodusPluginManager, PluginManifest, PluginView } from "../../../../plugins/plugins";
import { actionAddNodePropertyToSelected } from "../../../../core/actions";
import { PluginViewItem } from "./PluginView";
import { getNode, jumpToNode, setSelectedNodesIds } from "../../../../models/nodes";
import deleteIco from "../../../../assets/delete.svg";

const PluginCard = (manifest: PluginManifest, onClick: (manifest: PluginManifest) => void, isSelected: () => boolean) => {
    
    const applyToSelectedNodes = (e: MouseEvent) => {
        e.stopPropagation();
        actionAddNodePropertyToSelected("pluginId", manifest.id);
    }

    return (
        <div 
        class={styles.manifest}
        classList={{ [styles.selected]: isSelected() }}
        onClick={(_) => onClick(manifest)}>
            <div class={styles.manifestIcon}>
                {manifest.name.charAt(0).toUpperCase()}
            </div>
            <div class={styles.manifestDetailts}>
                <strong>{manifest.name}</strong>
                <span>v{manifest.version} · {manifest.publisher}</span>
            </div>
            <button
                class={styles.applyPluginBtn}
                onClick={applyToSelectedNodes}>
                Apply
            </button>
        </div>
    );
}

const InstaceCard = (
    instace: {view: PluginView, name: string, node: string}, 
    onClick: (view: PluginView) => void,
    isSelected: () => boolean
) => {
    return (
        <div
        class={styles.instace}
        classList={{ [styles.selected]: isSelected() }}
        onClick={(_) => {
            onClick(instace.view);
            setSelectedNodesIds([instace.node]);
            jumpToNode(getNode(instace.node));
        }}
        >
            <div
                style={{
                    background: getNode(instace.node)?.color || '#ccc',
                    width: '8px',
                    height: '32px',
                    "border-radius": '2px',
                    "flex-shrink": 0,
                }}
            />
            <div class={styles.instaceDetails}>
                <strong>{instace.name}</strong>
                <span>{getNode(instace.node)?.title || 'Untitled'}</span>
            </div>
            <img 
            src={deleteIco} 
            alt="delete" 
            onClick={(e) => {
                e.stopPropagation();
                nodusPluginManager.destroyNodePlugin(instace.node)
            }}
            />
        </div>
    )
}

const NotPlugin = () => {
    return (
        <div class={styles.pluginCard}>
            <p>Not plugin selected.</p>
        </div>
    )
}

const PluginCompletedCard = (manifest: PluginManifest | null) => {
    
    if(!manifest) return NotPlugin();
    
    return (
        <div class={styles.pluginCard}>

            <div class={styles.pluginCardHeader}>
                <div class={styles.manifestIcon}>
                    {manifest.name.charAt(0).toUpperCase()}
                </div>
                <div class={styles.pluginCardTitle}>
                    <h4>{manifest.name}</h4>
                    <span class={styles.publisher}>by {manifest.publisher}</span>
                </div>
            </div>

            <span class={styles.pluginIdentifier}>{manifest.id}</span>

            <div class={styles.pluginMeta}>
                <span>Version</span><span>{manifest.version}</span>
                <span>Min Modus</span><span>{manifest.nodusVersion}</span>
            </div>

            <Show when={manifest.description}>
                <p>{manifest.description}</p>
            </Show>

            <Show when={manifest.tags.length > 0}>
                <strong>Tags</strong>
                <div class={styles.tags}>
                    <For each={manifest.tags}>
                        {(tag) => 
                            <span>{tag}</span>
                        }
                    </For>
                </div>
            </Show>

            <Show when={manifest.permissions.length > 0}>
                <strong>Permissions</strong>
                <div class={styles.permissions}>
                    <For each={manifest.permissions}>
                        {(permission) => 
                            <span data-permission={permission}>{permission}</span>
                        }
                    </For>
                </div>
            </Show>

            <Show when={Object.keys(manifest.usageProperties || {}).length > 0}>
                <strong>Properties</strong>
                <div class={styles.properties}>
                    <For each={Object.entries(manifest.usageProperties)}>
                        {([key, description]) => 
                            <span><strong>{key}</strong>{description}</span>
                        }
                    </For>
                </div>
            </Show>

        </div>
    );
}

export const PluginPanel = () => {

    const [selectedView, setSelectedView] = createSignal<'registered' | 'instanced'>('registered');
    const [selectedPlugin, setSelectedPlugin] = createSignal<PluginManifest | null>(null);
    const [selectedInstance, setSelectedInstance] = createSignal<PluginView | null>(null);

    const activeInstances = createMemo(() => {
        nodusPluginManager.getVersion();
        return nodusPluginManager.getActivePluginsView()
    });

    const registeredPlugins  = createMemo(() => {
        nodusPluginManager.getVersion();
        return nodusPluginManager.getRegisteredPluginsManifest()
    });

    createEffect(() => {
        const list = activeInstances();
        const current = selectedInstance();
        if(current && !list.some(i => i.view === current)) {
            setSelectedInstance(null);
        }
    })

    onCleanup(() => {
        setSelectedPlugin(null);
        setSelectedInstance(null);
    });

    return (

        <Show when={isPluginPanelOpen() && !isCommandPaletteOpen()}>

            <div class={styles.pluginPanel}>


                <div class={styles.pluginHeader}>

                    <h3>{selectedView() === 'registered' ? "Installed Plugins" : "Active Instances"}</h3>

                    <Show when={selectedView() === 'registered'}>

                            <div class={styles.manifestLists}>
                                <For each={registeredPlugins()}>
                                    {(plugin) => (
                                        PluginCard(plugin, (v) => setSelectedPlugin(v), () => selectedPlugin()?.id === plugin.id)
                                    )}
                                </For>
                            </div>
                    </Show>

                    <Show when={selectedView() === 'instanced'}>

                            <div class={styles.manifestLists}>
                                <For each={activeInstances()}>
                                    {(plugin) => (
                                        InstaceCard(plugin, (v) => setSelectedInstance(v), () => selectedInstance() === plugin.view)
                                    )}
                                </For>
                            </div>
                    </Show>

                    <button
                    class={styles.goToInstancesBtn}
                    onClick={(_) => setSelectedView(selectedView() === 'registered'? 'instanced' : 'registered')}
                    >
                        {selectedView() === 'registered'? "→ Instances" : "← Plugins"}
                    </button>

                </div>

                <div class={styles.pluginViewSection}>
                    <Show when={selectedView() === 'registered'}>
                        { PluginCompletedCard(selectedPlugin()) }
                    </Show>

                    <Show when={selectedView() === 'instanced'}>
                        <PluginViewItem plugin={selectedInstance()}/>
                    </Show>
                </div>

            </div>
        </Show>
    )
}