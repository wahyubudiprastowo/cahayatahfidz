import React, { useRef, useState } from 'react';
import { User, X, CheckCircle2, Sparkles, Heart, Crown, Lock } from 'lucide-react';
import { LearningLevel, ChildProfile } from '../../types';
import { CompanionSpecies } from '../../types/companion';
import { COMPANION_SPECIES_LIST } from '../../data/companionData';
import { CompanionService } from '../../services/companionService';
import { StorageService } from '../../services/storageService';
import { Button } from '../common/Button';
import { CompanionSprite } from '../companion/CompanionSprite';
import { useAppAuth } from '../auth/ClerkAuthContext';

interface ChildProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onChildCreated: (child: ChildProfile) => void;
  isPro?: boolean;
  existingChildrenCount?: number;
  onOpenUpgradeModal?: () => void;
  isRequired?: boolean;
}

export const ChildProfileModal: React.FC<ChildProfileModalProps> = ({
  isOpen,
  onClose,
  onChildCreated,
  isPro = false,
  existingChildrenCount = 0,
  onOpenUpgradeModal,
  isRequired = false,
}) => {
  const [name, setName] = useState<string>('');
  const [avatar, setAvatar] = useState<string>('👧');
  const [learnerType, setLearnerType] = useState<'child' | 'parent'>('child');
  const [gender, setGender] = useState<'female' | 'male' | 'neutral'>('female');
  const [petSpecies, setPetSpecies] = useState<CompanionSpecies>('lumi');
  const [level, setLevel] = useState<LearningLevel>('pemula');
  const [birthYear, setBirthYear] = useState<string>('2018');
  const [petUpgradeNotice, setPetUpgradeNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const { getToken } = useAppAuth();

  if (!isOpen) return null;

  const isExceededFreeLimit = !isPro && existingChildrenCount >= 1;
  const isExceededProLimit = isPro && existingChildrenCount >= 5;
  const avatarsList = ['👧', '👦', '🧒', '🧕', '👳', '🌟', '🌱', '🌸', '🦁', '🐬'];

  const handleSelectPet = (speciesId: CompanionSpecies) => {
    if (!isPro && speciesId !== 'lumi') {
      const pet = COMPANION_SPECIES_LIST.find((p) => p.id === speciesId);
      setPetUpgradeNotice(
        `👑 Karakter ${pet?.name || speciesId} adalah fitur eksklusif PRO. Gunakan Lumi (Free) atau Upgrade ke PRO untuk membuka!`
      );
      return;
    }
    setPetSpecies(speciesId);
    setPetUpgradeNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (isExceededFreeLimit || isExceededProLimit) {
      onOpenUpgradeModal?.();
      return;
    }

    // Browser autofill may update the native input without firing React's
    // onChange event. Read the DOM value as a fallback so a visible name is
    // never treated as an empty form.
    const enteredName = nameInputRef.current?.value?.trim() || name.trim();
    if (!enteredName) {
      setFormError('Nama profil wajib diisi.');
      nameInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      const token = await getToken();
      if (!token) {
        setFormError('Sesi login belum siap. Silakan tunggu sebentar lalu coba lagi.');
        return;
      }

      const response = await fetch('/api/children', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: enteredName, learningLevel: level, birthYear: birthYear ? parseInt(birthYear, 10) : null }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        setFormError(payload.error || 'Profil belum tersimpan di cloud. Silakan coba lagi.');
        return;
      }
      const payload = await response.json().catch(() => ({}));
      const cloudChildId = typeof payload.child?.id === 'string' ? payload.child.id : undefined;
      if (!cloudChildId) {
        setFormError('Profil berhasil diproses tetapi ID cloud tidak ditemukan. Silakan coba lagi.');
        return;
      }

      const newChild = StorageService.createChild(
        enteredName,
        avatar,
        level,
        birthYear ? parseInt(birthYear, 10) : undefined,
        114,
        'An-Nas',
        cloudChildId
      );
      // Initialize chosen Sahabat Belajar companion
      CompanionService.setCompanionSpecies(newChild.id, petSpecies);

      onChildCreated(newChild);
      onClose();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Profil belum tersimpan. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border-2 border-[#C9E1ED] rounded-3xl p-4 sm:p-6 max-w-sm w-full max-h-[90dvh] overflow-y-auto shadow-2xl relative animate-in zoom-in-95 duration-200">
        {!isRequired && (
          <button
            onClick={onClose}
            aria-label="Tutup profil santri"
            className="absolute top-4 right-4 w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-[#EEF8FF] text-[#164C68] flex items-center justify-center hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        )}

        <div className="text-center mb-5">
          <div className="w-14 h-14 rounded-2xl bg-cyan-50 border border-cyan-200 text-3xl flex items-center justify-center mx-auto mb-2 shadow-xs">
            {avatar}
          </div>
          <h2 className="text-xl font-black text-[#164C68] font-heading">
            Buat Profil Belajar
          </h2>
          <p className="text-xs text-[#8C9BA7] font-medium mt-0.5">
            Pilih siapa yang akan belajar dan simpan progresnya secara terpisah
          </p>
        </div>

        {/* Free Tier Notice if attempting 2nd child */}
        {isExceededFreeLimit && (
          <div className="p-3 mb-4 bg-amber-50 border border-amber-300 rounded-2xl text-center space-y-2">
            <span className="text-xl block">👑</span>
            <h4 className="text-xs font-black text-amber-900">
              Multi-Anak Khusus Pengguna PRO
            </h4>
            <p className="text-[11px] text-amber-800 leading-snug">
              Akun Free dibatasi maksimal 1 anak. Upgrade ke PRO untuk menambah profil anak kedua dan seterusnya!
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenUpgradeModal?.();
              }}
              className="w-full py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-amber-950 font-black text-xs cursor-pointer shadow-xs"
            >
              Upgrade ke PRO Sekarang
            </button>
          </div>
        )}

        {isExceededProLimit && (
          <div className="p-3 mb-4 bg-slate-50 border border-slate-300 rounded-2xl text-center space-y-2">
            <span className="text-xl block">👨‍👩‍👧‍👦</span>
            <h4 className="text-xs font-black text-slate-800">Batas Profil PRO Tercapai</h4>
            <p className="text-[11px] text-slate-600 leading-snug">Paket PRO mendukung maksimal 5 profil anak. Hapus profil lama bila ingin menggantinya.</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-[#8C9BA7] uppercase tracking-wider block mb-1.5">Profil yang belajar</label>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['child', '👧 Anak / Santri'],
                ['parent', '🧑 Orang Tua / Wali'],
              ] as const).map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  onClick={() => setLearnerType(value)}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${learnerType === value ? 'bg-cyan-50 border-[#08B9EF] text-[#164C68] ring-1 ring-[#08B9EF]' : 'bg-white border-slate-200 text-slate-600'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-[#8C9BA7] uppercase tracking-wider block mb-1.5">Jenis profil</label>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['female', 'Perempuan', '👧'],
                ['male', 'Laki-laki', '👦'],
                ['neutral', 'Netral', '🧒'],
              ] as const).map(([value, label, icon]) => (
                <button
                  type="button"
                  key={value}
                  onClick={() => { setGender(value); setAvatar(icon); }}
                  className={`py-2 rounded-xl text-[11px] font-bold border transition-all ${gender === value ? 'bg-cyan-50 border-[#08B9EF] text-[#164C68] ring-1 ring-[#08B9EF]' : 'bg-white border-slate-200 text-slate-600'}`}
                >
                  {icon} {label}
                </button>
              ))}
            </div>
          </div>
          {/* Avatar selector */}
          <div>
            <label className="text-xs font-bold text-[#8C9BA7] uppercase tracking-wider block mb-1.5">
              Pilih Avatar
            </label>
            <div className="flex flex-wrap gap-2 justify-center">
              {avatarsList.map((av) => (
                <button
                  type="button"
                  key={av}
                  onClick={() => setAvatar(av)}
                  className={`w-10 h-10 rounded-2xl text-2xl flex items-center justify-center transition-all cursor-pointer ${
                    avatar === av
                      ? 'bg-[#08B9EF] shadow-md scale-110'
                      : 'bg-[#EEF8FF] hover:bg-[#d8eefc]'
                  }`}
                >
                  {av}
                </button>
              ))}
            </div>
          </div>

          {/* Sahabat Belajar selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[#8C9BA7] uppercase tracking-wider block">
                Pilih Sahabat Petualang (Pet)
              </label>
              <span className="text-[10px] text-[#08B9EF] font-bold">
                {isPro ? 'Semua Terbuka 👑' : 'Lumi (Free)'}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {COMPANION_SPECIES_LIST.map((pet) => {
                const isLocked = !isPro && pet.id !== 'lumi';

                return (
                  <button
                    type="button"
                    key={pet.id}
                    onClick={() => handleSelectPet(pet.id)}
                    className={`p-2 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 relative ${
                      petSpecies === pet.id
                        ? 'bg-cyan-50 border-[#08B9EF] shadow-md ring-2 ring-[#08B9EF]/40 scale-105'
                        : isLocked
                        ? 'bg-slate-50 border-slate-200 opacity-60 hover:opacity-80'
                        : 'bg-[#EEF8FF] border-slate-200 hover:bg-slate-100 opacity-80'
                    }`}
                    title={isLocked ? `${pet.name} (Khusus PRO)` : pet.description}
                  >
                    {isLocked && (
                      <span className="absolute top-1 right-1 text-[8px] bg-amber-400 text-amber-950 px-1 rounded-full font-black">
                        PRO
                      </span>
                    )}
                    <div className="w-10 h-10 flex items-center justify-center overflow-hidden">
                      <CompanionSprite species={pet.id} stage="hatchling" size={36} />
                    </div>
                    <span className="text-[9px] font-black text-[#164C68] truncate max-w-[50px] block">
                      {pet.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            {petUpgradeNotice ? (
              <p className="text-[10px] text-amber-900 bg-amber-50 border border-amber-300 rounded-xl p-2 mt-2 leading-relaxed font-bold animate-in fade-in">
                {petUpgradeNotice}
              </p>
            ) : (
              <p className="text-[10px] text-cyan-800 bg-cyan-50 border border-cyan-200 rounded-xl p-2 mt-2 leading-relaxed font-medium">
                ✨ <strong>{COMPANION_SPECIES_LIST.find((p) => p.id === petSpecies)?.name}:</strong>{' '}
                {COMPANION_SPECIES_LIST.find((p) => p.id === petSpecies)?.description}
              </p>
            )}
          </div>

          {/* Child Name */}
          <div>
            <label className="text-xs font-bold text-[#8C9BA7] uppercase tracking-wider block mb-1.5">
              {learnerType === 'child' ? 'Nama Panggilan Anak' : 'Nama Orang Tua / Wali'}
            </label>
            <input
              ref={nameInputRef}
              type="text"
              required
              disabled={isExceededFreeLimit}
              value={name}
              onChange={(e) => {
                setName(e.currentTarget.value);
                setFormError(null);
              }}
              onInput={(e) => setName(e.currentTarget.value)}
              autoComplete="off"
              autoCapitalize="words"
              placeholder={learnerType === 'child' ? 'Contoh: Fatimah / Yusuf' : 'Contoh: Ayah / Bunda'}
              className="w-full bg-[#EEF8FF] border border-[#C9E1ED] focus:border-[#08B9EF] rounded-2xl py-2.5 px-3.5 text-xs font-bold text-[#164C68] focus:outline-none disabled:opacity-50"
            />
            {formError && <p className="text-[11px] text-rose-600 font-bold mt-1.5">{formError}</p>}
          </div>

          {/* Learning Level */}
          <div>
            <label className="text-xs font-bold text-[#8C9BA7] uppercase tracking-wider block mb-1.5">
              Tingkat Hafalan
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['pemula', 'menengah', 'mahir'] as const).map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  disabled={isExceededFreeLimit}
                  onClick={() => setLevel(lvl)}
                  className={`py-2 rounded-xl text-xs font-bold capitalize transition-all ${
                    level === lvl
                      ? 'bg-[#08B9EF] text-white shadow-xs'
                      : 'bg-[#EEF8FF] text-[#164C68] hover:bg-[#d8eefc]'
                  } disabled:opacity-50`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Submit */}
          <div className="pt-2">
            <Button
              variant={isExceededFreeLimit ? 'secondary' : 'green'}
              size="lg"
              fullWidth
              type="submit"
              disabled={isSubmitting}
              icon={<CheckCircle2 size={18} />}
            >
              {isSubmitting ? 'Menyimpan...' : isExceededFreeLimit ? 'Buka Kunci PRO untuk Tambah Anak' : 'Simpan Profil Baru'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
