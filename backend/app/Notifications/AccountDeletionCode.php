<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class AccountDeletionCode extends Notification
{
    public function __construct(
        public string $code,
        public int $expiresInMinutes = 15,
    ) {}

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Código para excluir sua conta do Vibe')
            ->line('Recebemos um pedido para excluir sua conta do Vibe.')
            ->line("Seu código de confirmação é: {$this->code}")
            ->line("Ele vale por {$this->expiresInMinutes} minutos e só pode ser usado uma vez.")
            ->line('Se você não pediu a exclusão da conta, ignore este e-mail e troque sua senha por precaução.');
    }
}
