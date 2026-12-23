<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Código de uso único enviado ao e-mail da conta para confirmar ações
 * sensíveis sem senha conhecida (definir senha em conta Google) ou sem
 * login (exportar/excluir dados pelo canal de direitos).
 */
class AccountAccessCode extends Notification
{
    public function __construct(
        public string $code,
        public string $purpose,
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
        $action = match ($this->purpose) {
            'credentials' => 'definir uma senha para sua conta do Vibe',
            'rights-export' => 'exportar os dados da sua conta do Vibe',
            'rights-delete' => 'excluir sua conta do Vibe',
            default => 'confirmar uma ação na sua conta do Vibe',
        };

        return (new MailMessage)
            ->subject('Código de confirmação do Vibe')
            ->line("Recebemos um pedido para {$action}.")
            ->line("Seu código de confirmação é: {$this->code}")
            ->line("Ele vale por {$this->expiresInMinutes} minutos, só pode ser usado uma vez e só serve para essa ação.")
            ->line('Se você não fez esse pedido, ignore este e-mail: sem o código, nada acontece com a sua conta.');
    }
}
