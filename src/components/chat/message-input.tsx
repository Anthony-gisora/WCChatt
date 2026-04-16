"use client";

import { useState, useRef } from 'react';
import { useFirebase, useUser, errorEmitter, FirestorePermissionError } from '@/firebase';
import { collection, addDoc, serverTimestamp, doc, getDoc, setDoc, updateDoc, increment } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Image as ImageIcon, Send, Loader2, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';

const MAX_IMAGES_PER_DAY = 5;

export function MessageInput() {
  const { firestore, firebaseApp } = useFirebase();
  const { user } = useUser();
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const storage = getStorage(firebaseApp);

  const checkAndIncrementDailyLimit = async () => {
    if (!user || !firestore) return false;
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const limitId = `${user.uid}_${todayStr}`;
    const userLimitRef = doc(firestore, 'userDailyLimits', limitId);
    
    try {
      const docSnap = await getDoc(userLimitRef);
      if (!docSnap.exists()) {
        const data = { count: 1, date: todayStr };
        setDoc(userLimitRef, data).catch(async () => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: userLimitRef.path,
            operation: 'create',
            requestResourceData: data,
          }));
        });
        return true;
      } else {
        const data = docSnap.data();
        if (data.count >= MAX_IMAGES_PER_DAY) {
          toast({
            variant: "destructive",
            title: "Daily limit reached",
            description: `You've already uploaded your ${MAX_IMAGES_PER_DAY} daily images.`
          });
          return false;
        }
        const updateData = { count: increment(1) };
        updateDoc(userLimitRef, updateData).catch(async () => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: userLimitRef.path,
            operation: 'update',
            requestResourceData: updateData,
          }));
        });
        return true;
      }
    } catch (e: any) {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: userLimitRef.path,
        operation: 'get',
      }));
      return false;
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!user || !firestore || (!text.trim() && !selectedImage)) return;

    setUploading(true);
    let imageUrl = '';

    try {
      if (selectedImage) {
        const canUpload = await checkAndIncrementDailyLimit();
        if (!canUpload) {
          setUploading(false);
          return;
        }

        const imageRef = ref(storage, `images/${user.uid}/${Date.now()}_${selectedImage.name}`);
        const snapshot = await uploadBytes(imageRef, selectedImage);
        imageUrl = await getDownloadURL(snapshot.ref);
      }

      const messageData = {
        text: text.trim(),
        imageUrl,
        senderId: user.uid,
        senderName: user.displayName || 'Anonymous',
        timestamp: serverTimestamp()
      };

      addDoc(collection(firestore, 'messages'), messageData).catch(async () => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: 'messages',
          operation: 'create',
          requestResourceData: messageData,
        }));
      });

      setText('');
      setSelectedImage(null);
    } catch (error: any) {
      // General errors (like storage) are still toasted, but Firestore errors
      // are now emitted to the central listener.
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: error.message
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="relative">
      {selectedImage && (
        <div className="absolute bottom-full left-0 mb-4 p-3 bg-card border rounded-2xl shadow-xl flex items-center gap-3 animate-in slide-in-from-bottom-2">
          <div className="relative h-16 w-16 rounded-lg overflow-hidden bg-muted border">
            <img 
              src={URL.createObjectURL(selectedImage)} 
              alt="Preview" 
              className="h-full w-full object-cover" 
            />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium truncate max-w-[150px]">{selectedImage.name}</p>
            <p className="text-xs text-muted-foreground">Ready to share</p>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setSelectedImage(null)} className="h-8 w-8 text-destructive">
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      <form 
        onSubmit={handleSend} 
        className="flex items-center gap-2 p-1.5 bg-card border shadow-lg rounded-2xl focus-within:ring-2 focus-within:ring-primary/20 transition-all"
      >
        <input 
          type="file" 
          hidden 
          ref={fileInputRef} 
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              if (file.type.startsWith('image/')) {
                setSelectedImage(file);
              } else {
                toast({ variant: "destructive", title: "Invalid file", description: "Only image files are allowed." });
              }
            }
          }}
        />
        
        <Button 
          type="button" 
          variant="ghost" 
          size="icon" 
          className="h-11 w-11 rounded-xl shrink-0 hover:bg-accent hover:text-accent-foreground"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
        >
          <ImageIcon className="h-5 w-5" />
        </Button>

        <Input 
          className="border-none bg-transparent focus-visible:ring-0 text-md h-11" 
          placeholder="Type a message..." 
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={uploading}
        />

        <Button 
          type="submit" 
          className="h-11 px-6 rounded-xl shrink-0 shadow-md shadow-primary/20"
          disabled={uploading || (!text.trim() && !selectedImage)}
        >
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <span className="hidden sm:inline mr-2">Send</span>
              <Send className="h-4 w-4" />
            </>
          )}
        </Button>
      </form>
    </div>
  );
}