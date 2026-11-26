import logoutLogo from "../../../assets/logout.svg";
import myLogo from "../../../assets/NodusLogo.png";
import style from "../Lobby.module.css";
import { logout } from "../../../models/authStore";
import { useUser } from "../../../models/users";

export const HEADER = () => {
  return (
    <div>
      <div class={style.brand}>
        <img src={myLogo} alt="Nodus" />
        <h1>Nodus Flow</h1>
      </div>
      <p class={style.copyright}>© 2026 Bello's Projects</p>
    </div>
  );
};

export const USERNAME = () => {
  const user = useUser();
  return (
    <div class={style.userSection}>
      <span class={style.userName}>{user.name()}</span>
      <button class={style.logoutBtn} onClick={logout}>
        <img src={logoutLogo} alt="logout" />
      </button>
    </div>
  );
};

export const CREATE_FLOW = (onCreate: () => void, onJoin: () => void) => {
  return (
    <div class={style.createFlow}>
      <div class={style.subtitle}>Start a session</div>
      <button onClick={onCreate} id={style.newFlow}>New Flow</button>
      <div class={style.divider} />
      <span class={style.labelInfo}>or join existing</span>
      <label class={style.inputLabel}>Room ID</label>
      <input
        type="text"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        id={style.roomIdInput}
        maxLength="10"
        minLength="10"
      />
      <button onClick={onJoin} id={style.join}>Join by ID</button>
    </div>
  );
};

export const DEVICE_INFO = (props: {
  deviceId: string;
  daysLeft: number | null;
  expiryDate: Date | null;
  licenseType: 'finite' | 'unlimited' | null;
}) => {
  return (
    <div class={style.deviceInfo}>
      <p>Device: {props.deviceId}</p>
      {props.licenseType === 'unlimited' ? (
        <p>License: Unlimited</p>
      ) : props.expiryDate ? (
        <>
          <p>Days: {props.daysLeft ?? '—'}</p>
          <p>Expires: {props.expiryDate.toLocaleDateString('es-ES')}</p>
        </>
      ) : (
        <p>License: unavailable</p>
      )}
    </div>
  );
};