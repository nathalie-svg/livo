import { useState } from 'react';
import { User, Lock, Save, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { setPasswordOverride } from '@/lib/auth';

interface ProfileProps {
  email: string;
  displayName: string;
  onDisplayNameChange: (name: string) => void;
}

export function Profile({ email, displayName, onDisplayNameChange }: ProfileProps) {
  const [name, setName] = useState(displayName);
  const [nameSaved, setNameSaved] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaved, setPasswordSaved] = useState(false);

  function saveName() {
    if (!name.trim()) return;
    onDisplayNameChange(name.trim());
    setNameSaved(true);
    setTimeout(() => setNameSaved(false), 2000);
  }

  function updatePassword() {
    setPasswordError('');
    if (newPassword.length < 4) {
      setPasswordError('La contraseña debe tener al menos 4 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Las contraseñas no coinciden.');
      return;
    }
    setPasswordOverride(email, newPassword);
    setNewPassword('');
    setConfirmPassword('');
    setPasswordSaved(true);
    setTimeout(() => setPasswordSaved(false), 2000);
  }

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">Mi perfil</h1>
        <p className="text-sm text-ink-500 mt-0.5">Información de tu cuenta</p>
      </div>

      <div className="card p-5 space-y-4">
        <h3 className="font-semibold text-ink-900 flex items-center gap-2"><User className="w-4 h-4 text-ink-400" /> Cuenta</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Correo</label>
            <input value={email} disabled className="input opacity-60 cursor-not-allowed" />
          </div>
          <div>
            <label className="label">Nombre para mostrar</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="input" />
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={saveName} disabled={!name.trim()}>
            {nameSaved ? <><Check className="w-4 h-4" /> Guardado</> : <><Save className="w-4 h-4" /> Guardar cambios</>}
          </Button>
        </div>
      </div>

      <div className="card p-5 space-y-4">
        <h3 className="font-semibold text-ink-900 flex items-center gap-2"><Lock className="w-4 h-4 text-ink-400" /> Cambiar contraseña</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Nueva contraseña</label>
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">Confirmar contraseña</label>
            <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="input" />
          </div>
        </div>
        <p className="text-xs text-ink-400 mt-1">Si olvidas esta contraseña, no hay recuperación dentro de la app: solo se puede restablecer borrando los datos del navegador (localStorage) para este sitio.</p>
        {passwordError && <p className="text-sm text-danger-600">{passwordError}</p>}
        <div className="flex justify-end">
          <Button onClick={updatePassword} disabled={!newPassword || !confirmPassword}>
            {passwordSaved ? <><Check className="w-4 h-4" /> Actualizada</> : <><Save className="w-4 h-4" /> Actualizar contraseña</>}
          </Button>
        </div>
      </div>
    </div>
  );
}
