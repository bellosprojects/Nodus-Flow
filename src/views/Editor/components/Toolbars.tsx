import fullScreenIco from "../../../assets/fullscreen.svg";
import homeIco from "../../../assets/home.svg";
import autosaveIco from "../../../assets/autosave.svg";
import playIco from "../../../assets/play.svg";

import textIco from "../../../assets/text-adjust.svg";
import copyIco from "../../../assets/copy.svg";
import lockIco from "../../../assets/lock.svg";
import unLockIco from "../../../assets/unlock.svg";
import frontIco from "../../../assets/front.svg";
import backIco from "../../../assets/back.svg";
import deleteIco from "../../../assets/delete.svg";

import styles from "../Editor.module.css";

import { Show } from 'solid-js';

import { 
    exportedMousePos,
    isCommandPaletteOpen, 
    isConfigPanelOpen, 
    isEditPanelOpen, 
    isLayersPanelOpen, 
    isPluginPanelOpen, 
    isPressedEspace, 
    mouseOption, 
    setIsAutosavePAnelopen, 
    setIsCommandPaletteOpen, 
    setIsConfigPanelOpen, 
    setIsEditPanelOpen, 
    setIsLayersPanelOpen, 
    setIsPluginPanelOpen, 
    setMouseOption 
} from '../Editor';

import { nodusCanvas } from '../../../core/NodusCanvas';

import {
    activeNode,
    selectedNodes, 
    selectedNodesIds, 
    toolBeltPosition 
} from "../../../models/nodes";
import { redoStack, undoStack } from "../../../core/history";
import { userData } from "../../../models/userStore";
import { initDataFlow } from "../../../core/dataFlow";


export const LEFT_TOOLBAR = (onFullScreen: () => void, onHome: (() => void)) => {
    return (
        <div class={styles.toolbar}>

            {/* Panel de Propiedades */}
            <svg 
            class={`${styles.barItemInvert} ${isEditPanelOpen()? styles.selected : ""}`} onClick={(_) => setIsEditPanelOpen(prev => !prev)}
            width="24px" height="24px" viewBox="0 0 24 24"  xmlns="http://www.w3.org/2000/svg">
                <path d="M21.2799 6.40005L11.7399 15.94C10.7899 16.89 7.96987 17.33 7.33987 16.7C6.70987 16.07 7.13987 13.25 8.08987 12.3L17.6399 2.75002C17.8754 2.49308 18.1605 2.28654 18.4781 2.14284C18.7956 1.99914 19.139 1.92124 19.4875 1.9139C19.8359 1.90657 20.1823 1.96991 20.5056 2.10012C20.8289 2.23033 21.1225 2.42473 21.3686 2.67153C21.6147 2.91833 21.8083 3.21243 21.9376 3.53609C22.0669 3.85976 22.1294 4.20626 22.1211 4.55471C22.1128 4.90316 22.0339 5.24635 21.8894 5.5635C21.7448 5.88065 21.5375 6.16524 21.2799 6.40005V6.40005Z" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M11 4H6C4.93913 4 3.92178 4.42142 3.17163 5.17157C2.42149 5.92172 2 6.93913 2 8V18C2 19.0609 2.42149 20.0783 3.17163 20.8284C3.92178 21.5786 4.93913 22 6 22H17C19.21 22 20 20.2 20 18V13"stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>

            {/* Panel de Capas */}
            <svg 
            class={`${styles.barItem} ${isLayersPanelOpen()? styles.selected : ""}`} onClick={(_) => setIsLayersPanelOpen(prev => !prev)}
            fill="#none" width="24px" height="24px" viewBox="0 0 32 32" version="1.1" xmlns="http://www.w3.org/2000/svg">
                <path d="M0.682 9.431l14.847 8.085c0.149 0.081 0.313 0.122 0.479 0.122 0.163 0 0.326-0.040 0.474-0.12l15.003-8.085c0.327-0.176 0.53-0.52 0.525-0.892s-0.216-0.711-0.547-0.88l-14.848-7.54c-0.283-0.143-0.617-0.144-0.902-0.002l-15.002 7.54c-0.332 0.167-0.545 0.505-0.551 0.877s0.196 0.717 0.521 0.895zM16.161 2.134l12.692 6.446-12.843 6.921-12.693-6.912zM31.292 15.010l-2.968-1.507-2.142 1.155 2.5 1.27-12.842 6.921-12.694-6.912 2.666-1.34-2.136-1.164-3.135 1.575c-0.332 0.167-0.545 0.505-0.551 0.877s0.196 0.717 0.521 0.895l14.847 8.085c0.149 0.081 0.313 0.122 0.479 0.122 0.163 0 0.326-0.040 0.474-0.12l15.003-8.085c0.327-0.176 0.53-0.52 0.525-0.892s-0.215-0.711-0.546-0.88zM31.292 22.010l-2.811-1.382-2.142 1.155 2.344 1.145-12.843 6.921-12.694-6.912 2.478-1.121-2.136-1.164-2.947 1.357c-0.332 0.167-0.545 0.505-0.551 0.877s0.196 0.717 0.521 0.895l14.847 8.085c0.149 0.081 0.313 0.122 0.479 0.122 0.163 0 0.326-0.040 0.475-0.12l15.003-8.085c0.327-0.176 0.53-0.52 0.525-0.892-0.005-0.373-0.215-0.712-0.546-0.88z"></path>
            </svg>

            {/* Paleta de comandos */}
            <svg 
            class={`${styles.barItemInvert} ${isCommandPaletteOpen()? styles.selected : ""}`} onClick={(_) => setIsCommandPaletteOpen(prev => !prev)}
            width="24px" height="24px" viewBox="0 0 24 24"  xmlns="http://www.w3.org/2000/svg">
                <path d="M12 19H21M3 5L11 12L3 19" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>

            {/* Panel de Plugins */}
            <svg class={`${styles.barItemInvert} ${isPluginPanelOpen()? styles.selected : ""}`} onClick={(_) => setIsPluginPanelOpen(prev => !prev)}
                id="Icons" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" 
                viewBox="0 0 32 32">
                <path class="st0" d="M5.5,26.5L5.5,26.5c1.9,1.9,5.1,1.9,7,0L16,23l-7-7l-3.5,3.5C3.5,21.5,3.5,24.6,5.5,26.5z"/>
                <line class="st0" x1="8" y1="15" x2="17" y2="24"/>
                <line class="st0" x1="10" y1="17" x2="14" y2="13"/>
                <line class="st0" x1="15" y1="22" x2="19" y2="18"/>
                <line class="st0" x1="2" y1="30" x2="5" y2="27"/>
                <path class="st0" d="M26.5,5.5L26.5,5.5c-1.9-1.9-5.1-1.9-7,0L16,9l7,7l3.5-3.5C28.5,10.5,28.5,7.4,26.5,5.5z"/>
                <line class="st0" x1="30" y1="2" x2="27" y2="5"/>
            </svg>

            {/* Separador */}
            <div class={styles.separator} />

            {/* Cuadrado (Por remover) */}
            <div
                classList={{[styles.square]: true, [styles.active]: mouseOption() === 'create'}}
                title="Create node (N)"
                onClick={() => setMouseOption('create')}
            ></div>

            {/* Mouse de seleccion */}
            <svg class={`${styles.barItem} ${(mouseOption() == 'select' && !isPressedEspace())? styles.selected : ""}`} onClick={(_) => setMouseOption('select')}
            width="800px" height="800px" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path d="M6 3v18l5-7h9zm4.485 10L7 17.88V5.058L17.108 13z" fill-rule="evenodd"/>
                <path fill="none" d="M0 0h24v24H0z"/>
            </svg>

            {/* Mouse de arrastre */}
            <svg class={`${styles.barItem} ${(mouseOption() == 'move' || isPressedEspace())? styles.selected : ""}`} onClick={(_) => setMouseOption('move')}
            xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid" width="31.906" height="31.906"
                viewBox="0 0 31.906 31.906">
                <path d="M31.567,16.699 L27.622,20.644 C27.427,20.838 27.172,20.936 26.917,20.936 C26.662,20.936 26.407,20.838 26.212,20.644 C25.822,20.254 25.822,19.623 26.212,19.234 L28.539,16.906 L16.945,16.906 L16.945,28.502 L19.234,26.214 C19.623,25.824 20.254,25.824 20.644,26.214 C21.033,26.603 21.033,27.234 20.644,27.624 L16.655,31.612 C16.624,31.644 16.583,31.657 16.548,31.683 C16.479,31.736 16.413,31.793 16.332,31.827 C16.210,31.877 16.080,31.904 15.950,31.904 C15.950,31.904 15.950,31.904 15.949,31.904 C15.949,31.904 15.949,31.904 15.948,31.904 C15.936,31.904 15.927,31.898 15.915,31.897 C15.672,31.889 15.431,31.798 15.245,31.612 L11.257,27.624 C10.867,27.234 10.867,26.603 11.257,26.214 C11.646,25.824 12.277,25.824 12.667,26.214 L15.000,28.547 L15.000,16.906 L3.358,16.906 L5.687,19.234 C6.076,19.623 6.076,20.254 5.687,20.644 C5.493,20.838 5.237,20.936 4.982,20.936 C4.727,20.936 4.471,20.838 4.277,20.644 L0.286,16.655 C0.099,16.468 -0.006,16.215 -0.006,15.950 C-0.006,15.817 0.021,15.687 0.072,15.566 C0.122,15.445 0.196,15.335 0.287,15.244 L4.277,11.257 C4.666,10.867 5.298,10.867 5.687,11.257 C6.076,11.646 6.076,12.277 5.687,12.667 L3.399,14.953 L15.000,14.953 L15.000,3.351 L12.665,5.687 C12.275,6.076 11.644,6.076 11.255,5.687 C10.865,5.297 10.865,4.666 11.255,4.277 L15.225,0.306 C15.394,0.115 15.642,-0.003 15.947,-0.004 C16.077,-0.004 16.207,0.022 16.329,0.073 C16.452,0.123 16.562,0.197 16.654,0.289 L20.642,4.277 C21.031,4.666 21.031,5.297 20.642,5.687 C20.447,5.881 20.192,5.979 19.937,5.979 C19.682,5.979 19.427,5.881 19.232,5.687 L16.945,3.400 L16.945,14.953 L28.498,14.953 L26.212,12.667 C25.822,12.277 25.822,11.646 26.212,11.257 C26.601,10.867 27.232,10.867 27.622,11.257 L31.609,15.244 C31.701,15.336 31.775,15.447 31.826,15.569 C31.876,15.691 31.902,15.821 31.902,15.951 C31.902,16.270 31.773,16.528 31.567,16.699 Z"/>
            </svg>

            {/* Mouse de conexion */}
            <svg  class={`${styles.barItem} ${(mouseOption() == 'connect' && !isPressedEspace())? styles.selected : ""}`} onClick={(_) => setMouseOption('connect')}
            width="24px" height="24px" viewBox="0 0 24 24"  xmlns="http://www.w3.org/2000/svg">
                <path d="M14 10C14 9.44771 13.5523 9 13 9H12.5C9.46243 9 7 11.4624 7 14.5C7 17.5376 9.46243 20 12.5 20H17.5C20.5376 20 23 17.5376 23 14.5C23 12.0091 21.3441 9.90488 19.073 9.22823C18.5098 9.06042 18 9.52887 18 10.1166V10.1683C18 10.6659 18.3745 11.0735 18.8345 11.2634C20.1055 11.788 21 13.0395 21 14.5C21 16.433 19.433 18 17.5 18H12.5C10.567 18 9 16.433 9 14.5C9 12.567 10.567 11 12.5 11H13C13.5523 11 14 10.5523 14 10Z" />
                <path d="M11.5 4C14.5376 4 17 6.46243 17 9.5C17 12.5376 14.5376 15 11.5 15H11C10.4477 15 10 14.5523 10 14C10 13.4477 10.4477 13 11 13H11.5C13.433 13 15 11.433 15 9.5C15 7.567 13.433 6 11.5 6H6.5C4.567 6 3 7.567 3 9.5C3 10.9605 3.89451 12.212 5.16553 12.7366C5.62548 12.9264 6 13.3341 6 13.8317V13.8834C6 14.4711 5.49024 14.9396 4.92699 14.7718C2.65592 14.0951 1 11.9909 1 9.5C1 6.46243 3.46243 4 6.5 4H11.5Z" />
            </svg>

            {/* separador */}
            <div class={styles.separator} />

            {/* Panel de configuracion */}
            <svg classList={{[styles.barItem]: true, [styles.selected]: isConfigPanelOpen()}} onClick={(_) => setIsConfigPanelOpen(prev => !prev)}
            width="24px" height="24px" viewBox="0 0 30 30" xmlns="http://www.w3.org/2000/svg">
                <path d="M22.5 15c-.822 0-1.5.678-1.5 1.5v.785c-.393.114-.77.267-1.13.465l-.313-.314c-.582-.582-1.54-.582-2.12 0-.583.58-.583 1.54 0 2.12l.313.315c-.2.36-.354.736-.47 1.13h-.78c-.822 0-1.5.678-1.5 1.5s.678 1.5 1.5 1.5h.785c.114.393.267.77.465 1.13l-.314.313c-.582.582-.582 1.54 0 2.12.58.583 1.54.583 2.12 0l.315-.313c.36.2.736.354 1.13.47v.78c0 .822.678 1.5 1.5 1.5s1.5-.678 1.5-1.5v-.785c.393-.114.77-.267 1.13-.465l.313.314c.582.582 1.54.582 2.12 0 .583-.58.583-1.54 0-2.12l-.313-.315c.2-.36.354-.736.47-1.13h.78c.822 0 1.5-.678 1.5-1.5s-.678-1.5-1.5-1.5h-.785c-.114-.393-.267-.77-.465-1.13l.314-.313c.582-.582.582-1.54 0-2.12-.58-.583-1.54-.583-2.12 0l-.315.313c-.36-.2-.736-.354-1.13-.47v-.78c0-.822-.678-1.5-1.5-1.5zm0 1c.286 0 .5.214.5.5v1c0 .328.084.508.38.588.57.115 1.112.34 1.597.66.198.132.462.106.63-.062l.543-.543c.202-.202.505-.202.707 0 .202.202.202.505 0 .707l-.543.543c-.168.167-.195.43-.064.628.32.486.544 1.028.658 1.597.08.302.344.383.592.383h1c.286 0 .5.214.5.5 0 .286-.214.5-.5.5h-1c-.394 0-.528.158-.588.38-.115.57-.34 1.112-.66 1.597-.132.198-.106.462.062.63l.543.543c.202.202.202.505 0 .707-.202.202-.505.202-.707 0l-.543-.543c-.167-.168-.43-.195-.628-.064-.486.32-1.028.544-1.597.658-.264.07-.383.34-.383.592v1c0 .286-.214.5-.5.5-.286 0-.5-.214-.5-.5v-1c0-.37-.138-.523-.38-.588-.57-.115-1.112-.34-1.597-.66-.198-.132-.462-.106-.63.062l-.543.543c-.202.202-.505.202-.707 0-.202-.202-.202-.505 0-.707l.543-.543c.168-.167.195-.43.064-.628-.32-.486-.544-1.028-.658-1.597-.05-.252-.262-.383-.592-.383h-1c-.286 0-.5-.214-.5-.5 0-.286.214-.5.5-.5h1c.445 0 .524-.143.588-.38.115-.57.34-1.112.66-1.597.132-.198.106-.462-.062-.63l-.543-.543c-.202-.202-.202-.505 0-.707.202-.202.505-.202.707 0l.543.543c.167.168.43.195.628.064.486-.32 1.028-.544 1.597-.658.402-.092.383-.406.383-.592v-1c0-.286.214-.5.5-.5zm0 4c-1.375 0-2.5 1.125-2.5 2.5s1.125 2.5 2.5 2.5 2.5-1.125 2.5-2.5-1.125-2.5-2.5-2.5zm0 1c.834 0 1.5.666 1.5 1.5s-.666 1.5-1.5 1.5-1.5-.666-1.5-1.5.666-1.5 1.5-1.5zm-10-13C10.02 8 8 10.02 8 12.5s2.02 4.5 4.5 4.5 4.5-2.02 4.5-4.5S14.98 8 12.5 8zm0 1c1.94 0 3.5 1.56 3.5 3.5S14.44 16 12.5 16 9 14.44 9 12.5 10.56 9 12.5 9zm-1-9c-.822 0-1.5.678-1.5 1.5v1.91c-.763.21-1.494.51-2.182.9L5.943 2.437c-.582-.582-1.54-.582-2.123 0L2.406 3.85c-.58.58-.58 1.54 0 2.12l1.887 1.887c-.382.677-.68 1.394-.887 2.143H1.5c-.822 0-1.5.678-1.5 1.5v2c0 .822.678 1.5 1.5 1.5h1.908c.207.757.507 1.48.893 2.164l-1.894 1.893c-.582.582-.582 1.54 0 2.123l1.414 1.414c.582.582 1.54.582 2.123 0l1.897-1.9c.68.39 1.404.69 2.16.898V23.5c0 .822.678 1.5 1.5 1.5h2c.664 0 .66-1 0-1h-2c-.286 0-.5-.214-.5-.5v-2.234c0-.234-.16-.437-.39-.49-.93-.212-1.82-.58-2.63-1.09-.196-.124-.452-.095-.617.068l-.006.01-.003.004-2.118 2.12c-.2.2-.507.2-.71 0l-1.413-1.415c-.2-.202-.2-.508 0-.71l2.123-2.12.004-.004.002-.003c.162-.165.19-.42.067-.616-.508-.81-.874-1.7-1.085-2.63-.052-.23-.255-.39-.49-.39H1.5c-.286 0-.5-.214-.5-.5v-2c0-.286.214-.5.5-.5h2.234c.234 0 .437-.16.49-.39.21-.923.574-1.806 1.077-2.61.125-.198.095-.454-.07-.62L3.113 5.265c-.202-.202-.202-.505 0-.707l1.414-1.414c.202-.202.508-.202.71 0L7.34 5.248c.165.165.42.194.62.07.814-.512 1.71-.88 2.647-1.093.228-.052.39-.255.39-.49V1.5c0-.286.214-.5.5-.5h2c.286 0 .5.214.5.5v2.234c0 .234.16.437.39.49.93.212 1.817.58 2.626 1.089.197.123.454.094.62-.07l2.1-2.1c.202-.202.505-.202.707 0l1.414 1.414c.202.202.202.505 0 .707L19.764 7.36c-.165.164-.194.42-.07.62.506.81.87 1.697 1.08 2.63.053.228.256.39.49.39H23.5c.286 0 .5.214.5.5v2c0 .668 1 .652 1 0v-2c0-.822-.678-1.5-1.5-1.5h-1.908c-.207-.756-.505-1.48-.89-2.164l1.862-1.865c.582-.58.582-1.54 0-2.12L21.15 2.436c-.58-.582-1.54-.582-2.12 0l-1.87 1.87c-.68-.39-1.405-.69-2.16-.898V1.5c0-.822-.678-1.5-1.5-1.5z"/>
            </svg>

            {/* Run (dataFlow) */}
            <svg class={styles.barItemInvert} onClick={(_) => initDataFlow()} style={{display: userData.currentProjectProperties.enableDataFlowMode ? 'block' : 'none'}}
            width="24px" height="24px" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M16.6582 9.28638C18.098 10.1862 18.8178 10.6361 19.0647 11.2122C19.2803 11.7152 19.2803 12.2847 19.0647 12.7878C18.8178 13.3638 18.098 13.8137 16.6582 14.7136L9.896 18.94C8.29805 19.9387 7.49907 20.4381 6.83973 20.385C6.26501 20.3388 5.73818 20.0469 5.3944 19.584C5 19.053 5 18.1108 5 16.2264V7.77357C5 5.88919 5 4.94701 5.3944 4.41598C5.73818 3.9531 6.26501 3.66111 6.83973 3.6149C7.49907 3.5619 8.29805 4.06126 9.896 5.05998L16.6582 9.28638Z" stroke-width="2" stroke-linejoin="round"/>
            </svg>

            {/* Panel de autoguardado */}
            <svg class={styles.barItem} onClick={() => {
                setIsAutosavePAnelopen(prev => !prev);
            }} width="24px" height="24px" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2V8C12 9.10457 12.8954 10 14 10H20V20C20 21.1046 19.1046 22 18 22H11.1904C12.3112 20.8321 13 19.2465 13 17.5C13 13.9101 10.0899 11 6.5 11C5.6141 11 4.76959 11.1772 4 11.4982V4C4 2.89543 4.89543 2 6 2H12Z" />
                <path d="M13.5 2.5V8C13.5 8.27614 13.7239 8.5 14 8.5H19.5L13.5 2.5Z"/>
                <path d="M12 17.5C12 14.4624 9.53757 12 6.5 12C3.46243 12 1 14.4624 1 17.5C1 20.5376 3.46243 23 6.5 23C9.53757 23 12 20.5376 12 17.5ZM6.49778 14.3765C7.39698 14.3765 8.23565 14.7592 8.82415 15.4156C8.91033 15.5117 8.99052 15.6131 9.06422 15.7191C9.22182 15.9459 9.16575 16.2575 8.939 16.4151C8.71225 16.5727 8.40067 16.5166 8.24307 16.2899C8.1929 16.2177 8.13828 16.1486 8.07957 16.0831C7.67881 15.6361 7.10981 15.3765 6.49778 15.3765C5.69424 15.3765 4.98349 15.8262 4.62343 16.5001H5.50129C5.77743 16.5001 6.00129 16.7239 6.00129 17.0001C6.00129 17.2762 5.77743 17.5001 5.50129 17.5001H3.96561C3.93693 17.5026 3.90772 17.5026 3.87825 17.5001H3.5C3.22386 17.5001 3 17.2762 3 17.0001V15.0001C3 14.7239 3.22386 14.5001 3.5 14.5001C3.77614 14.5001 4 14.7239 4 15.0001V15.6235C4.57371 14.8613 5.48554 14.3765 6.49778 14.3765ZM9 19.3706C8.42654 20.1363 7.51259 20.6236 6.49778 20.6236C5.59599 20.6236 4.75514 20.2387 4.1665 19.579C4.08465 19.4873 4.00824 19.3908 3.93771 19.2901C3.7793 19.0639 3.83425 18.7521 4.06045 18.5937C4.28664 18.4353 4.59842 18.4903 4.75682 18.7165C4.80484 18.785 4.85688 18.8507 4.91264 18.9132C5.3135 19.3625 5.88399 19.6236 6.49778 19.6236C7.30129 19.6236 8.01208 19.1739 8.37215 18.5H7.5C7.22386 18.5 7 18.2761 7 18C7 17.7239 7.22386 17.5 7.5 17.5H9.5C9.77614 17.5 10 17.7239 10 18V20C10 20.2761 9.77614 20.5 9.5 20.5C9.22386 20.5 9 20.2761 9 20V19.3706Z"/>
            </svg>
            
            {/* Boton de Fullscreen */}
            <svg  class={styles.barItemInvert} onClick={onFullScreen}
            width="24px" height="24px" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M9.00002 3.99998H4.00004L4 9M20 8.99999V4L15 3.99997M15 20H20L20 15M4 15L4 20L9.00002 20" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>

            {/* Boton de Home (Lobby) */}
            <svg  class={styles.barItemInvert} onClick={onHome}
            width="24px" height="24px" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M3.99999 10L12 3L20 10L20 20H15V16C15 15.2044 14.6839 14.4413 14.1213 13.8787C13.5587 13.3161 12.7956 13 12 13C11.2043 13 10.4413 13.3161 9.87868 13.8787C9.31607 14.4413 9 15.2043 9 16V20H4L3.99999 10Z" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>

        </div>
    );
};

export const TOOL_BELT = () => {
    // Importar las acciones necesarias
    const handleBulkFitHeight = () => {
        import("../../../core/actions").then(({ actionBulkFitHeight }) => actionBulkFitHeight());
    };
    
    const handleBulkCopy = () => {
        import("../../../core/actions").then(({ actionBulkCopy }) => actionBulkCopy());
    };
    
    const handleBulkToFront = () => {
        import("../../../core/actions").then(({ actionBulkToFront }) => actionBulkToFront());
    };
    
    const handleBulkToBack = () => {
        import("../../../core/actions").then(({ actionBulkToBack }) => actionBulkToBack());
    };
    
    const handleDeleteSelected = () => {
        import("../../../core/actions").then(({ actionDeleteSelectedNodes }) => actionDeleteSelectedNodes());
    };
    
    const handleToggleLock = () => {
        import("../../../core/actions").then(({ actionToggleLockNodes }) => {
            actionToggleLockNodes(selectedNodesIds(), !selectedNodes().every(n => n.lock));
        });
    };

    return (
        <Show when={selectedNodes().length > 0}>
            <div class={styles.toolBelt}
                style={{left: `${toolBeltPosition()?.x}px`,
                top: `${toolBeltPosition()?.y}px`}}>
                <Show when={activeNode()?.properties.code !== undefined}>
                    <div class={styles.toolBeltButton} data-tooltip="Play Code">
                        <img src={playIco} alt="" onClick={() => {}}/>
                    </div>
                </Show>
                <div class={styles.toolBeltButton} data-tooltip="Fit height">
                    <img src={textIco} alt="" onClick={handleBulkFitHeight}/>
                </div>
                <div class={styles.toolBeltButton} data-tooltip="Copy">
                    <img src={copyIco} alt="" onClick={handleBulkCopy}/>
                </div>
                <div class={styles.toolBeltButton} data-tooltip={selectedNodes().some(node => node.lock) ? "Unlock" : "Lock"}>
                    <img src={selectedNodes().some(node => node.lock)? lockIco : unLockIco} alt="" onClick={handleToggleLock}/>
                </div>
                <div class={styles.toolBeltButton} data-tooltip="Bring to front">
                    <img src={frontIco} alt="" onClick={handleBulkToFront}/>
                </div>
                <div class={styles.toolBeltButton} data-tooltip="Send to back">
                    <img src={backIco} alt="" onClick={handleBulkToBack}/>
                </div>
                <div class={styles.toolBeltButton} data-tooltip="Delete">
                    <img src={deleteIco} alt="" onClick={handleDeleteSelected}/>
                </div>
            </div>
        </Show>
    );
};

const LAST_ACTIONS = () => {

    const undoLabel = undoStack().length > 0? undoStack()[undoStack().length - 1].label : null;
    const redoLabel = redoStack().length > 0? redoStack()[redoStack().length - 1].label : null;

    return (
        <Show when={userData.currentProjectProperties.showHistory}>
            <div class={styles.lastActions}>
                <Show when={undoLabel}>
                    <span class={styles.action}>{`Undo: ${undoLabel}`}</span>
                </Show>
                <Show when={redoLabel}>
                    <span class={styles.action}>{`Redo: ${redoLabel}`}</span>
                </Show>
            </div>
        </Show>
    );
};

export const CURRENT_POSITION = (showHistory: boolean) => {

    return (
        <div class={styles.position}>
            <Show when={userData.currentProjectProperties.showCameraInfo}>
                {`(${exportedMousePos().x.toFixed(0)},${exportedMousePos().y.toFixed(0)}) x${nodusCanvas.camera.zoom().toFixed(2)}`}
            </Show>
            <Show when={showHistory}>
                { LAST_ACTIONS() }
            </Show>
        </div>
    );
};